-- =====================================================================
--  SENTINELAS DA SERRA - esquema do banco (Supabase / Postgres)
--  Rode este arquivo inteiro no SQL Editor do projeto.
--  Pode ser executado de novo sem perder dados (idempotente).
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Dispositivos (uma linha por ESP32, identificado pelo MAC)
-- ---------------------------------------------------------------------
create table if not exists public.dispositivos (
  device_id      text primary key check (device_id ~ '^[0-9A-F]{2}(:[0-9A-F]{2}){5}$'),
  nome           text not null,
  localidade     text,
  latitude       double precision,
  longitude      double precision,
  ssid           text,
  criado_em      timestamptz not null default now(),
  visto_em       timestamptz,
  ativo          boolean not null default true
);

-- ---------------------------------------------------------------------
-- 2. Leituras e eventos
--    tipo = 'leitura'       -> temperatura/umidade validas
--           'ativacao'      -> sinal 555.555 (primeira vez nesta rede)
--           'falha_sensor'  -> sinal 999 (uma leitura falhou)
--           'reset_sensor'  -> sinal 777 (12 falhas seguidas, vai reiniciar)
--           'watchdog'      -> sinal 666 (reiniciou por travamento)
-- ---------------------------------------------------------------------
create table if not exists public.leituras (
  id             bigint generated always as identity primary key,
  device_id      text not null references public.dispositivos(device_id) on delete cascade,
  registrado_em  timestamptz not null default now(),
  tipo           text not null check (tipo in ('leitura','ativacao','falha_sensor','reset_sensor','watchdog')),
  temperatura    numeric(5,2) check (temperatura between -40 and 80),
  umidade        numeric(5,2) check (umidade between 0 and 100),
  ssid           text,
  rssi           smallint,
  check (tipo <> 'leitura' or (temperatura is not null and umidade is not null))
);

create index if not exists leituras_device_tempo_idx
  on public.leituras (device_id, registrado_em desc);

-- ---------------------------------------------------------------------
-- 3. Chave dos dispositivos (fica fora do alcance da API publica)
-- ---------------------------------------------------------------------
create schema if not exists privado;
revoke all on schema privado from public, anon, authenticated;

create table if not exists privado.config (
  chave  text primary key,
  valor  text not null
);

-- ---------------------------------------------------------------------
-- 4. Risco de incendio (Indice de Angstrom adaptado, 0 a 100)
--    I = U/20 + (27 - T)/10   -> quanto MENOR, maior o risco
--    I >= 4.0  baixo | 3.0-4.0 moderado | 2.5-3.0 alto
--    2.0-2.5 muito alto | < 2.0 critico
--    Mesmo calculo usado no painel (assets/risco.js).
-- ---------------------------------------------------------------------
create or replace function public.indice_angstrom(t numeric, u numeric)
returns numeric language sql immutable as $$
  select round((u / 20.0) + ((27.0 - t) / 10.0), 2)
$$;

create or replace function public.nivel_risco(t numeric, u numeric)
returns text language sql immutable as $$
  select case
    when t is null or u is null then null
    when public.indice_angstrom(t, u) < 2.0 then 'critico'
    when public.indice_angstrom(t, u) < 2.5 then 'muito_alto'
    when public.indice_angstrom(t, u) < 3.0 then 'alto'
    when public.indice_angstrom(t, u) < 4.0 then 'moderado'
    else 'baixo'
  end
$$;

-- ---------------------------------------------------------------------
-- 5. Funcao chamada pelo ESP32 (unica porta de escrita)
--    Converte os sinais 555.555 / 666 / 777 / 999 em eventos.
-- ---------------------------------------------------------------------
create or replace function public.registrar_leitura(
  p_device_id   text,
  p_chave       text,
  p_temperatura numeric,
  p_umidade     numeric,
  p_ssid        text default null,
  p_rssi        integer default null
) returns jsonb
language plpgsql
security definer
set search_path = public, privado
as $$
declare
  v_tipo   text;
  v_mac    text := upper(trim(p_device_id));
  v_temp   numeric := p_temperatura;
  v_umid   numeric := p_umidade;
begin
  if p_chave is null or p_chave <> (select valor from privado.config where chave = 'device_key') then
    raise exception 'chave invalida' using errcode = '28000';
  end if;

  v_tipo := case
    when round(p_temperatura, 3) = 555.555 then 'ativacao'
    when p_temperatura = 666 then 'watchdog'
    when p_temperatura = 777 then 'reset_sensor'
    when p_temperatura = 999 then 'falha_sensor'
    else 'leitura'
  end;
  if v_tipo <> 'leitura' then
    v_temp := null;
    v_umid := null;
  end if;

  insert into dispositivos (device_id, nome, ssid, visto_em)
  values (v_mac, 'Sentinela ' || right(replace(v_mac, ':', ''), 4), p_ssid, now())
  on conflict (device_id) do update
    set visto_em = now(),
        ssid     = coalesce(excluded.ssid, dispositivos.ssid);

  insert into leituras (device_id, tipo, temperatura, umidade, ssid, rssi)
  values (v_mac, v_tipo, v_temp, v_umid, p_ssid, p_rssi);

  return jsonb_build_object(
    'ok', true,
    'tipo', v_tipo,
    'risco', nivel_risco(v_temp, v_umid)
  );
end;
$$;

revoke all on function public.registrar_leitura(text, text, numeric, numeric, text, integer) from public;
grant execute on function public.registrar_leitura(text, text, numeric, numeric, text, integer) to anon, authenticated;

-- ---------------------------------------------------------------------
-- 6. Visao com a ultima leitura valida de cada dispositivo
-- ---------------------------------------------------------------------
create or replace view public.ultima_leitura
with (security_invoker = true) as
select distinct on (d.device_id)
  d.device_id, d.nome, d.localidade, d.latitude, d.longitude, d.visto_em,
  l.registrado_em, l.temperatura, l.umidade,
  public.indice_angstrom(l.temperatura, l.umidade) as indice,
  public.nivel_risco(l.temperatura, l.umidade)     as risco
from public.dispositivos d
left join public.leituras l
  on l.device_id = d.device_id and l.tipo = 'leitura'
where d.ativo
order by d.device_id, l.registrado_em desc nulls last;

-- ---------------------------------------------------------------------
-- 7. Seguranca (RLS): o painel publico so LE; ninguem escreve direto
-- ---------------------------------------------------------------------
alter table public.dispositivos enable row level security;
alter table public.leituras     enable row level security;

drop policy if exists "leitura publica dispositivos" on public.dispositivos;
create policy "leitura publica dispositivos" on public.dispositivos
  for select to anon, authenticated using (ativo);

drop policy if exists "leitura publica leituras" on public.leituras;
create policy "leitura publica leituras" on public.leituras
  for select to anon, authenticated using (true);

revoke insert, update, delete on public.dispositivos, public.leituras from anon, authenticated;
grant select on public.dispositivos, public.leituras, public.ultima_leitura to anon, authenticated;

-- ---------------------------------------------------------------------
-- 8. Tempo real para o painel atualizar sozinho
-- ---------------------------------------------------------------------
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'leituras'
  ) then
    alter publication supabase_realtime add table public.leituras;
  end if;
end $$;
