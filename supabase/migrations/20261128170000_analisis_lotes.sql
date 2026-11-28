-- =====================================================================
-- AgroScore · Resultados del análisis satelital / terreno / clima por lote
-- (depende de 20261128150000_lotes.sql)
--
-- Se guarda un registro por corrida, para ver la evolución en el tiempo
-- (p. ej. cómo sube el riesgo a medida que avanza la temporada de lluvias).
-- Lo escribe el servidor (service role) o un banco; el emprendedor sólo lee.
-- =====================================================================
create type public.riesgo_inundacion as enum ('bajo', 'medio', 'alto', 'muy alto');

create table public.lote_analisis (
  id                    uuid primary key default gen_random_uuid(),
  lote_id               uuid not null references public.lotes (id) on delete cascade,
  fecha                 date not null default current_date,
  version_modelo        text not null,
  riesgo_inundacion     int not null check (riesgo_inundacion between 0 and 100),
  categoria_riesgo      public.riesgo_inundacion not null,
  cultivo_detectado     text,                 -- null si no hay datos Sentinel
  coincide_declarado    boolean,
  ndvi_actual           numeric(4,2),
  terreno               jsonb not null,       -- pendiente, HAND, TWI, cuenca de aporte, bajo sin salida…
  clima                 jsonb not null,       -- lluvia vs normal, humedad de suelo, pronóstico, ENSO
  satelite              jsonb,                -- fenología, crecimiento, historial de agua
  factores              jsonb not null default '[]'::jsonb,
  alertas               jsonb not null default '[]'::jsonb,
  created_at            timestamptz not null default now()
);

create index on public.lote_analisis (lote_id, fecha desc);

alter table public.lote_analisis enable row level security;

create policy "analisis: ver" on public.lote_analisis for select to authenticated
  using ((select public.es_banco()) or exists (
    select 1 from public.lotes l where l.id = lote_id and public.es_duenio_proyecto(l.proyecto_id)));
create policy "analisis: crear (banco)" on public.lote_analisis for insert to authenticated
  with check ((select public.es_banco()));

grant select, insert on public.lote_analisis to authenticated;

-- Último análisis de cada lote (para la ficha y para el score)
create or replace view public.lote_analisis_ultimo with (security_invoker = true) as
select distinct on (lote_id) *
from public.lote_analisis
order by lote_id, fecha desc, created_at desc;

grant select on public.lote_analisis_ultimo to authenticated;
