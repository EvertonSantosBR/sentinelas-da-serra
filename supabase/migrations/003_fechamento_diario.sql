-- =====================================================================
--  003 - Fechamento diario: consolida, arquiva e libera espaco
--
--  Durante o dia o ESP32 grava uma leitura a cada 5 min (288 por dia).
--  Toda madrugada o GitHub Actions:
--    1. chama consolidar_dia()  -> grava 24 linhas por hora + 1 resumo do dia
--    2. gera PDF (graficos) e Excel (todas as leituras) e salva no GitHub
--    3. chama arquivar_dia()    -> confere a contagem, guarda os links e
--                                  apaga as leituras de 5 min daquele dia
--  O mapa de calor passa a ler as horas consolidadas dos dias fechados.
--  Escrita protegida pela chave 'arquivo_key' (privado.config).
--  Idempotente: pode rodar de novo.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Tabelas consolidadas
-- ---------------------------------------------------------------------
create table if not exists public.leituras_horarias (
  device_id    text not null references public.dispositivos(device_id) on delete cascade,
  dia          date not null,
  hora         smallint not null check (hora between 0 and 23),
  leituras     integer not null,
  temp_media   numeric(5,2), temp_min numeric(5,2), temp_max numeric(5,2),
  umid_media   numeric(5,2), umid_min numeric(5,2), umid_max numeric(5,2),
  indice_medio numeric(5,2), indice_min numeric(5,2), indice_max numeric(5,2),
  primary key (device_id, dia, hora)
);

create table if not exists public.resumo_diario (
  device_id          text not null references public.dispositivos(device_id) on delete cascade,
  dia                date not null,
  leituras           integer not null,
  horas_com_dados    integer not null,
  temp_media numeric(5,2), temp_min numeric(5,2), temp_max numeric(5,2),
  temp_min_em timestamptz, temp_max_em timestamptz,
  umid_media numeric(5,2), umid_min numeric(5,2), umid_max numeric(5,2),
  umid_min_em timestamptz,
  indice_medio numeric(5,2), indice_min numeric(5,2), indice_min_em timestamptz,
  nivel_predominante text,      -- nivel com mais horas no dia (empate: o mais grave)
  nivel_pior         text,      -- pior momento (menor indice)
  horas_por_nivel    jsonb not null default '{}'::jsonb,
  eventos            jsonb not null default '[]'::jsonb,
  arquivo_pdf        text,
  arquivo_xlsx       text,
  consolidado_em     timestamptz not null default now(),
  arquivado_em       timestamptz,   -- preenchido quando as leituras de 5 min sao apagadas
  primary key (device_id, dia)
);

alter table public.leituras_horarias enable row level security;
alter table public.resumo_diario     enable row level security;

drop policy if exists "leitura publica horarias" on public.leituras_horarias;
create policy "leitura publica horarias" on public.leituras_horarias for select to anon, authenticated using (true);
drop policy if exists "leitura publica resumo" on public.resumo_diario;
create policy "leitura publica resumo" on public.resumo_diario for select to anon, authenticated using (true);

revoke insert, update, delete on public.leituras_horarias, public.resumo_diario from anon, authenticated;
grant select on public.leituras_horarias, public.resumo_diario to anon, authenticated;

-- ---------------------------------------------------------------------
-- 2. Nivel a partir do indice (mesmos limites de nivel_risco)
-- ---------------------------------------------------------------------
create or replace function public.nivel_do_indice(i numeric)
returns text language sql immutable as $$
  select case
    when i is null then null
    when i < 2.0 then 'critico'
    when i < 2.5 then 'muito_alto'
    when i < 3.0 then 'alto'
    when i < 4.0 then 'moderado'
    else 'baixo'
  end
$$;

create or replace function public.gravidade_nivel(n text)
returns integer language sql immutable as $$
  select array_position(array['baixo','moderado','alto','muito_alto','critico'], n)
$$;

-- ---------------------------------------------------------------------
-- 3. Dias que ja terminaram e ainda tem leituras de 5 min
-- ---------------------------------------------------------------------
create or replace function public.dias_abertos()
returns table (device_id text, dia date, leituras integer)
language sql stable security invoker set search_path = public as $$
  select d.device_id, d.dia, d.n
  from (
    select l.device_id, (l.registrado_em at time zone 'America/Sao_Paulo')::date as dia, count(*)::integer as n
    from public.leituras l
    where l.tipo = 'leitura'
      and (l.registrado_em at time zone 'America/Sao_Paulo')::date
          < (now() at time zone 'America/Sao_Paulo')::date
    group by 1, 2
  ) d
  -- dia ja arquivado do qual sobrou so a ultima leitura protegida: nada a fazer
  where not exists (
    select 1 from public.resumo_diario r
    where r.device_id = d.device_id and r.dia = d.dia and r.arquivado_em is not null
  )
  order by 2, 1;
$$;
grant execute on function public.dias_abertos() to anon, authenticated;

-- ---------------------------------------------------------------------
-- 4. Consolidar: horas + resumo (nao apaga nada)
-- ---------------------------------------------------------------------
create or replace function public.consolidar_dia(p_chave text, p_device_id text, p_dia date)
returns jsonb
language plpgsql security definer set search_path = public, privado as $$
declare
  v_mac  text := upper(trim(p_device_id));
  v_tz   text := 'America/Sao_Paulo';
  v_n    integer;
  v_res  jsonb;
begin
  if p_chave is null or p_chave is distinct from (select valor from privado.config where chave = 'arquivo_key') then
    raise exception 'chave invalida' using errcode = '28000';
  end if;
  if p_dia >= (now() at time zone v_tz)::date then
    raise exception 'o dia % ainda nao terminou', p_dia using errcode = '22023';
  end if;

  -- dia ja arquivado: so resta a leitura protegida, nao recalcula por cima
  select to_jsonb(r) into v_res from resumo_diario r
  where r.device_id = v_mac and r.dia = p_dia and r.arquivado_em is not null;
  if v_res is not null then
    return v_res;
  end if;

  create temporary table base on commit drop as
    select l.id, l.registrado_em, l.temperatura, l.umidade,
           indice_angstrom(l.temperatura, l.umidade) as indice,
           extract(hour from l.registrado_em at time zone v_tz)::smallint as hora
    from leituras l
    where l.device_id = v_mac and l.tipo = 'leitura'
      and (l.registrado_em at time zone v_tz)::date = p_dia;

  select count(*) into v_n from base;
  if v_n = 0 then
    -- dia ja arquivado antes: devolve o que esta guardado
    select to_jsonb(r) into v_res from resumo_diario r where r.device_id = v_mac and r.dia = p_dia;
    if v_res is null then raise exception 'sem leituras em %', p_dia using errcode = 'P0002'; end if;
    return v_res;
  end if;

  insert into leituras_horarias as h (device_id, dia, hora, leituras,
    temp_media, temp_min, temp_max, umid_media, umid_min, umid_max, indice_medio, indice_min, indice_max)
  select v_mac, p_dia, hora, count(*),
         round(avg(temperatura), 2), min(temperatura), max(temperatura),
         round(avg(umidade), 2), min(umidade), max(umidade),
         round(avg(indice), 2), min(indice), max(indice)
  from base group by hora
  on conflict (device_id, dia, hora) do update set
    leituras = excluded.leituras,
    temp_media = excluded.temp_media, temp_min = excluded.temp_min, temp_max = excluded.temp_max,
    umid_media = excluded.umid_media, umid_min = excluded.umid_min, umid_max = excluded.umid_max,
    indice_medio = excluded.indice_medio, indice_min = excluded.indice_min, indice_max = excluded.indice_max;

  insert into resumo_diario as r (device_id, dia, leituras, horas_com_dados,
    temp_media, temp_min, temp_max, temp_min_em, temp_max_em,
    umid_media, umid_min, umid_max, umid_min_em,
    indice_medio, indice_min, indice_min_em,
    nivel_predominante, nivel_pior, horas_por_nivel, eventos, consolidado_em)
  select v_mac, p_dia, v_n,
    (select count(*) from leituras_horarias where device_id = v_mac and dia = p_dia),
    (select round(avg(temperatura), 2) from base),
    (select min(temperatura) from base), (select max(temperatura) from base),
    (select registrado_em from base order by temperatura asc, registrado_em limit 1),
    (select registrado_em from base order by temperatura desc, registrado_em limit 1),
    (select round(avg(umidade), 2) from base),
    (select min(umidade) from base), (select max(umidade) from base),
    (select registrado_em from base order by umidade asc, registrado_em limit 1),
    (select round(avg(indice), 2) from base),
    (select min(indice) from base),
    (select registrado_em from base order by indice asc, registrado_em limit 1),
    (select nivel from (
        select nivel_do_indice(indice_medio) as nivel, count(*) as horas
        from leituras_horarias where device_id = v_mac and dia = p_dia
        group by 1 order by horas desc, gravidade_nivel(nivel_do_indice(indice_medio)) desc limit 1) p),
    nivel_do_indice((select min(indice) from base)),
    coalesce((select jsonb_object_agg(nivel, horas) from (
        select nivel_do_indice(indice_medio) as nivel, count(*) as horas
        from leituras_horarias where device_id = v_mac and dia = p_dia group by 1) q), '{}'::jsonb),
    coalesce((select jsonb_agg(jsonb_build_object('registrado_em', e.registrado_em, 'tipo', e.tipo, 'ssid', e.ssid) order by e.registrado_em)
       from leituras e where e.device_id = v_mac and e.tipo <> 'leitura'
         and (e.registrado_em at time zone v_tz)::date = p_dia), '[]'::jsonb),
    now()
  on conflict (device_id, dia) do update set
    leituras = excluded.leituras, horas_com_dados = excluded.horas_com_dados,
    temp_media = excluded.temp_media, temp_min = excluded.temp_min, temp_max = excluded.temp_max,
    temp_min_em = excluded.temp_min_em, temp_max_em = excluded.temp_max_em,
    umid_media = excluded.umid_media, umid_min = excluded.umid_min, umid_max = excluded.umid_max,
    umid_min_em = excluded.umid_min_em,
    indice_medio = excluded.indice_medio, indice_min = excluded.indice_min, indice_min_em = excluded.indice_min_em,
    nivel_predominante = excluded.nivel_predominante, nivel_pior = excluded.nivel_pior,
    horas_por_nivel = excluded.horas_por_nivel, eventos = excluded.eventos,
    consolidado_em = excluded.consolidado_em;

  select to_jsonb(r) into v_res from resumo_diario r where r.device_id = v_mac and r.dia = p_dia;
  return v_res;
end;
$$;

-- ---------------------------------------------------------------------
-- 5. Arquivar: guarda os links dos arquivos e apaga as leituras de 5 min.
--    So apaga se a contagem bater com o que foi para o PDF/Excel.
--    A ultima leitura de cada aparelho nunca e apagada (o painel mostra
--    "ultima leitura" mesmo se a estacao ficar dias fora do ar).
-- ---------------------------------------------------------------------
create or replace function public.arquivar_dia(
  p_chave text, p_device_id text, p_dia date, p_total integer, p_pdf text, p_xlsx text
) returns jsonb
language plpgsql security definer set search_path = public, privado as $$
declare
  v_mac      text := upper(trim(p_device_id));
  v_tz       text := 'America/Sao_Paulo';
  v_n        integer;
  v_ultima   bigint;
  v_apagadas integer;
begin
  if p_chave is null or p_chave is distinct from (select valor from privado.config where chave = 'arquivo_key') then
    raise exception 'chave invalida' using errcode = '28000';
  end if;
  if not exists (select 1 from resumo_diario where device_id = v_mac and dia = p_dia) then
    raise exception 'dia % nao foi consolidado', p_dia using errcode = 'P0002';
  end if;
  if p_pdf !~ '^https://' or p_xlsx !~ '^https://' then
    raise exception 'links dos arquivos invalidos' using errcode = '22023';
  end if;

  select count(*) into v_n from leituras
  where device_id = v_mac and tipo = 'leitura' and (registrado_em at time zone v_tz)::date = p_dia;
  select max(id) into v_ultima from leituras where device_id = v_mac and tipo = 'leitura';

  -- se ja foi arquivado (sobrou so a ultima leitura), so atualiza links
  if v_n > 1 and v_n <> p_total then
    raise exception 'contagem diferente: banco tem %, arquivo tem %', v_n, p_total using errcode = '22023';
  end if;

  delete from leituras
  where device_id = v_mac and tipo = 'leitura'
    and (registrado_em at time zone v_tz)::date = p_dia
    and id <> v_ultima;
  get diagnostics v_apagadas = row_count;

  update resumo_diario
     set arquivo_pdf = p_pdf, arquivo_xlsx = p_xlsx, arquivado_em = now()
   where device_id = v_mac and dia = p_dia;

  return jsonb_build_object('ok', true, 'apagadas', v_apagadas, 'dia', p_dia, 'device_id', v_mac);
end;
$$;

revoke all on function public.consolidar_dia(text, text, date) from public;
revoke all on function public.arquivar_dia(text, text, date, integer, text, text) from public;
grant execute on function public.consolidar_dia(text, text, date) to anon, authenticated;
grant execute on function public.arquivar_dia(text, text, date, integer, text, text) to anon, authenticated;

-- ---------------------------------------------------------------------
-- 6. Mapa de calor: horas consolidadas (dias fechados) + leituras ao vivo
-- ---------------------------------------------------------------------
create or replace function public.mapa_calor(p_device_id text, p_dias integer default 14)
returns table (
  dia          date,
  hora         smallint,
  leituras     integer,
  temp_media   numeric, temp_min  numeric, temp_max  numeric,
  umid_media   numeric, umid_min  numeric, umid_max  numeric,
  indice_medio numeric, indice_min numeric, indice_max numeric
)
language sql stable security invoker set search_path = public as $$
  with janela as (
    select (date_trunc('day', now() at time zone 'America/Sao_Paulo')
            - make_interval(days => greatest(1, least(coalesce(p_dias, 14), 31)) - 1))::date as dia0
  ),
  fechadas as (
    select h.dia, h.hora, h.leituras, h.temp_media, h.temp_min, h.temp_max,
           h.umid_media, h.umid_min, h.umid_max, h.indice_medio, h.indice_min, h.indice_max
    from public.leituras_horarias h, janela j
    where h.device_id = upper(trim(p_device_id)) and h.dia >= j.dia0
  ),
  base as (
    select l.registrado_em at time zone 'America/Sao_Paulo' as local_em,
           l.temperatura, l.umidade,
           public.indice_angstrom(l.temperatura, l.umidade) as indice
    from public.leituras l, janela j
    where l.device_id = upper(trim(p_device_id))
      and l.tipo = 'leitura'
      and l.registrado_em >= (j.dia0::timestamp at time zone 'America/Sao_Paulo')
  ),
  ao_vivo as (
    select local_em::date as dia, extract(hour from local_em)::smallint as hora, count(*)::integer as leituras,
           round(avg(temperatura), 2) as temp_media, min(temperatura) as temp_min, max(temperatura) as temp_max,
           round(avg(umidade), 2) as umid_media, min(umidade) as umid_min, max(umidade) as umid_max,
           round(avg(indice), 2) as indice_medio, min(indice) as indice_min, max(indice) as indice_max
    from base
    where local_em::date not in (select distinct f.dia from fechadas f)
    group by 1, 2
  )
  select * from fechadas
  union all
  select * from ao_vivo
  order by 1, 2;
$$;

revoke all on function public.mapa_calor(text, integer) from public;
grant execute on function public.mapa_calor(text, integer) to anon, authenticated;

-- ---------------------------------------------------------------------
-- 7. Chave do fechamento diario (crie uma vez; o valor vai para o
--    segredo ARQUIVO_KEY do GitHub Actions)
-- ---------------------------------------------------------------------
insert into privado.config (chave, valor)
values ('arquivo_key', encode(extensions.gen_random_bytes(24), 'hex'))
on conflict (chave) do nothing;
