-- =====================================================================
--  002 - Agregacao horaria para o mapa de calor
--  Agrupa as leituras validas por dia e hora no fuso America/Sao_Paulo.
--  Fica no banco porque 31 dias de leituras a cada 5 min sao ~9 mil
--  linhas; agregadas viram no maximo 744 (31 x 24), abaixo do limite de
--  1000 linhas por resposta da API do Supabase.
--  Idempotente: pode rodar de novo.
-- =====================================================================

create or replace function public.mapa_calor(p_device_id text, p_dias integer default 14)
returns table (
  dia          date,
  hora         smallint,
  leituras     integer,
  temp_media   numeric, temp_min  numeric, temp_max  numeric,
  umid_media   numeric, umid_min  numeric, umid_max  numeric,
  indice_medio numeric, indice_min numeric, indice_max numeric
)
language sql
stable
security invoker
set search_path = public
as $$
  with janela as (
    -- meia-noite local do primeiro dia da janela (hoje conta como 1 dia)
    select ((date_trunc('day', now() at time zone 'America/Sao_Paulo')
             - make_interval(days => greatest(1, least(coalesce(p_dias, 14), 31)) - 1))
            at time zone 'America/Sao_Paulo') as inicio
  ),
  base as (
    select l.registrado_em at time zone 'America/Sao_Paulo' as local_em,
           l.temperatura, l.umidade,
           public.indice_angstrom(l.temperatura, l.umidade) as indice
    from public.leituras l, janela j
    where l.device_id = upper(trim(p_device_id))
      and l.tipo = 'leitura'
      and l.registrado_em >= j.inicio
  )
  select local_em::date,
         extract(hour from local_em)::smallint,
         count(*)::integer,
         round(avg(temperatura), 2), min(temperatura), max(temperatura),
         round(avg(umidade), 2),     min(umidade),     max(umidade),
         round(avg(indice), 2),      min(indice),      max(indice)
  from base
  group by 1, 2
  order by 1, 2;
$$;

revoke all on function public.mapa_calor(text, integer) from public;
grant execute on function public.mapa_calor(text, integer) to anon, authenticated;
