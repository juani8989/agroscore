-- =====================================================================
-- AgroScore · Lotes (parcelas) y su peso en el score
--
-- Cada proyecto declara los lotes donde produce: superficie, tenencia
-- (propio / arrendado / ...), ubicación (polígono GeoJSON), aptitud del
-- suelo y riesgo hídrico de la zona. El banco verifica título o contrato.
--
-- El polígono queda listo para la etapa siguiente (análisis satelital:
-- NDVI histórico por lote).
--
-- Nuevo reparto del score (0 a 1000):
--   Capacidad financiera   225  (antes 250)
--   Proyecto productivo    150  (antes 200; la escala sale de los lotes)
--   Experiencia            125  (antes 150)
--   Riesgo clima/zona      125  (antes 150; suma riesgo hídrico de los lotes)
--   Cumplimiento           100
--   Transparencia          125  (antes 150)
--   Lotes                  150  NUEVO: tenencia + aptitud + respaldo
-- Proyectos sin tierra (sin lotes y sin hectáreas, ej. sala de extracción
-- o agtech): el pilar Lotes no aplica y el resto se lleva a escala 1000.
-- =====================================================================

create type public.tenencia_lote as enum ('propio', 'arrendado', 'aparceria', 'comodato', 'otro');
create type public.riesgo_hidrico as enum ('bajo', 'medio', 'alto');

create table public.lotes (
  id                   uuid primary key default gen_random_uuid(),
  proyecto_id          uuid not null references public.proyectos (id) on delete cascade,
  nombre               text not null,
  hectareas            numeric(10,2) not null check (hectareas > 0),
  tenencia             public.tenencia_lote not null,
  contrato_hasta       date,                       -- vencimiento del arriendo / aparcería
  uso_actual           text,                       -- ej. "soja 1ra", "pastura", "pino taeda"
  provincia            text,
  localidad            text,
  lat                  numeric(9,6),               -- centroide
  lng                  numeric(9,6),
  poligono             jsonb,                      -- GeoJSON Polygon (para el análisis satelital)
  indice_productivo    int check (indice_productivo between 0 and 100),  -- IP de cartas de suelo INTA
  riesgo_hidrico       public.riesgo_hidrico,      -- inundación / sequía de la zona
  comprobante_path     text,                       -- título o contrato en Storage
  estado_verificacion  public.estado_verificacion not null default 'declarado',
  created_at           timestamptz not null default now(),
  constraint contrato_si_no_es_propio check (tenencia = 'propio' or contrato_hasta is not null or tenencia in ('comodato', 'otro'))
);

create index on public.lotes (proyecto_id);

alter table public.lotes enable row level security;

-- El banco puede editar para marcar verificado / rechazado (igual que origen_fondos)
create policy "lote: ver"     on public.lotes for select to authenticated using (public.es_duenio_proyecto(proyecto_id) or (select public.es_banco()));
create policy "lote: crear"   on public.lotes for insert to authenticated with check (public.es_duenio_proyecto(proyecto_id));
create policy "lote: editar"  on public.lotes for update to authenticated using (public.es_duenio_proyecto(proyecto_id) or (select public.es_banco()));
create policy "lote: borrar"  on public.lotes for delete to authenticated using (public.es_duenio_proyecto(proyecto_id));

grant select, insert, update, delete on public.lotes to authenticated;

-- =====================================================================
-- Motor de score v2
-- =====================================================================
create or replace function public.calcular_score(p_solicitud_id uuid)
returns public.scores
language plpgsql security definer set search_path = '' as $$
declare
  v_sol      public.solicitudes;
  v_pro      public.proyectos;
  v_emp      public.emprendedores;
  v_fin      numeric; v_proy numeric; v_exp numeric; v_rie numeric; v_cum numeric; v_tra numeric; v_lot numeric;
  v_ratio    numeric;
  v_cred_tot int; v_cred_dev int;
  v_fuentes  int; v_peso_fuentes numeric; v_sin_comp int;
  v_plan     numeric;
  -- lotes
  v_vence        date;
  v_lotes        int;
  v_ha_lotes     numeric;
  v_ha           numeric;
  v_f_tenencia   numeric; v_f_aptitud numeric; v_f_respaldo numeric; v_f_zona numeric;
  v_sin_ip       int; v_sin_poli int; v_sin_doc int; v_riesgo_alto int;
  v_arr_corto    text;
  v_ha_corto     numeric;
  v_aplica_lotes boolean;
  v_suma         numeric;
  v_desglose     jsonb;
  v_total    int;
  v_cat      char(1);
  v_recs     jsonb := '[]'::jsonb;
  v_result   public.scores;
begin
  select * into v_sol from public.solicitudes where id = p_solicitud_id;
  if not found then raise exception 'Solicitud % no existe', p_solicitud_id; end if;

  -- Sólo el dueño, un banco, o un proceso sin sesión (seed/servidor) puede recalcular
  if auth.uid() is not null and not (public.es_banco() or public.es_duenio_solicitud(p_solicitud_id)) then
    raise exception 'Sin permiso para calcular este score';
  end if;

  select * into v_pro from public.proyectos where id = v_sol.proyecto_id;
  select * into v_emp from public.emprendedores where id = v_pro.emprendedor_id;

  -- ---------- Lotes: agregados ponderados por hectárea ----------
  -- Un arriendo "cubre" el crédito si vence después de la última cuota.
  v_vence := (v_sol.created_at + make_interval(months => v_sol.plazo_meses))::date;

  select count(*),
         coalesce(sum(l.hectareas), 0),
         -- Tenencia: propio 1 · arriendo/aparcería que cubre el plazo 0.75 · que no lo cubre 0.35 · comodato/otro 0.25
         coalesce(sum(l.hectareas * case
             when l.tenencia = 'propio' then 1.0
             when l.tenencia in ('arrendado', 'aparceria') and l.contrato_hasta >= v_vence then 0.75
             when l.tenencia in ('arrendado', 'aparceria') then 0.35
             else 0.25 end) / nullif(sum(l.hectareas), 0), 0),
         -- Aptitud: índice productivo del suelo (sin dato: neutro 0.5)
         coalesce(sum(l.hectareas * coalesce(l.indice_productivo / 100.0, 0.5)) / nullif(sum(l.hectareas), 0), 0),
         -- Respaldo: 40% ubicación dibujada + 60% título/contrato según verificación
         coalesce(sum(l.hectareas * (
             case when l.poligono is not null then 0.4 else 0 end
           + 0.6 * case l.estado_verificacion
                     when 'verificado' then 1.0 when 'con_comprobante' then 0.6
                     when 'declarado' then 0.2 else 0 end
           )) / nullif(sum(l.hectareas), 0), 0),
         -- Zona: riesgo hídrico bajo 1 · medio 0.5 · alto 0 (sin dato: 0.5)
         coalesce(sum(l.hectareas * case l.riesgo_hidrico when 'bajo' then 1.0 when 'alto' then 0 else 0.5 end)
                  / nullif(sum(l.hectareas), 0), 0.5),
         count(*) filter (where l.indice_productivo is null),
         count(*) filter (where l.poligono is null),
         count(*) filter (where l.estado_verificacion = 'declarado'),
         count(*) filter (where l.riesgo_hidrico = 'alto'),
         string_agg(l.nombre, ', ') filter (where l.tenencia in ('arrendado', 'aparceria') and l.contrato_hasta < v_vence),
         coalesce(sum(l.hectareas) filter (where l.tenencia in ('arrendado', 'aparceria') and l.contrato_hasta < v_vence), 0)
    into v_lotes, v_ha_lotes, v_f_tenencia, v_f_aptitud, v_f_respaldo, v_f_zona,
         v_sin_ip, v_sin_poli, v_sin_doc, v_riesgo_alto, v_arr_corto, v_ha_corto
    from public.lotes l where l.proyecto_id = v_pro.id;

  v_aplica_lotes := v_lotes > 0 or coalesce(v_pro.hectareas, 0) > 0;
  v_ha := case when v_lotes > 0 then v_ha_lotes else coalesce(v_pro.hectareas, 0) end;

  -- 1) Capacidad financiera (225)
  v_ratio := case when v_pro.ingresos_anuales > 0 then v_pro.deudas_actuales / v_pro.ingresos_anuales else 1 end;
  v_fin := 135 * greatest(0, 1 - v_ratio)
         + 90 * least(1, (v_pro.capital_propio / v_sol.monto) / 0.5);
  if v_ratio > 0.5 then
    v_recs := v_recs || jsonb_build_object('texto', 'Bajá tu nivel de deuda: hoy es el ' || round(v_ratio * 100) || '% de tus ingresos', 'puntos', round(135 * least(v_ratio, 1) - 67));
  end if;
  if v_pro.capital_propio < v_sol.monto * 0.5 then
    v_recs := v_recs || jsonb_build_object('texto', 'Aportá más capital propio (ideal: 50% del monto pedido)', 'puntos', round(90 - 90 * (v_pro.capital_propio / v_sol.monto) / 0.5));
  end if;

  -- 2) Proyecto productivo (150): escala (de los lotes si hay) + propuesta + proyección
  v_proy := 30 * least(1, v_ha / 300)
          + 60 * case when length(coalesce(v_pro.propuesta, '')) >= 50 then 1 else 0 end
          + 60 * least(1, coalesce(v_pro.proyeccion_ingresos, 0) / (v_sol.monto * 1.3));
  if length(coalesce(v_pro.propuesta, '')) < 50 then
    v_recs := v_recs || jsonb_build_object('texto', 'Detallá tu propuesta a futuro: qué vas a producir y cómo devolvés el crédito', 'puntos', 60);
  end if;

  -- 3) Experiencia (125)
  v_exp := 85 * least(1, v_emp.anios_experiencia / 10.0)
         + case when coalesce(v_emp.formacion, '') <> '' then 40 else 0 end;
  if coalesce(v_emp.formacion, '') = '' then
    v_recs := v_recs || jsonb_build_object('texto', 'Cargá tu formación (cursos, carrera, capacitaciones INTA)', 'puntos', 40);
  end if;

  -- 4) Riesgo climático / zona (125): riego + seguro + riesgo hídrico de los lotes
  v_rie := case when v_pro.tiene_riego then 35 else 0 end
         + case when v_pro.tiene_seguro then 40 else 0 end
         + case when v_aplica_lotes then 50 * v_f_zona else 25 end;
  if not v_pro.tiene_seguro then
    v_recs := v_recs || jsonb_build_object('texto', 'Contratá un seguro agrícola', 'puntos', 40);
  end if;
  if not v_pro.tiene_riego then
    v_recs := v_recs || jsonb_build_object('texto', 'Sumá riego o cobertura ante sequía', 'puntos', 35);
  end if;

  -- 5) Cumplimiento (100)
  select count(*) filter (where credito_monto is not null),
         count(*) filter (where credito_monto is not null and credito_devuelto)
    into v_cred_tot, v_cred_dev
    from public.antecedentes where emprendedor_id = v_emp.id;
  v_cum := case when coalesce(v_emp.cuit, '') <> '' then 30 else 0 end
         + case when v_cred_tot > 0 then 70.0 * v_cred_dev / v_cred_tot else 35 end;  -- sin historial: neutro
  if coalesce(v_emp.cuit, '') = '' then
    v_recs := v_recs || jsonb_build_object('texto', 'Cargá tu CUIT', 'puntos', 30);
  end if;

  -- 6) Transparencia (125)
  select count(*),
         coalesce(sum(case estado_verificacion
                        when 'verificado' then 1.0
                        when 'con_comprobante' then 0.6
                        when 'declarado' then 0.2
                        else 0 end), 0),
         count(*) filter (where estado_verificacion = 'declarado')
    into v_fuentes, v_peso_fuentes, v_sin_comp
    from public.origen_fondos where proyecto_id = v_pro.id;
  select coalesce(sum(monto), 0) into v_plan from public.plan_uso_fondos where solicitud_id = v_sol.id;
  v_tra := case when v_fuentes > 0 then 85 * v_peso_fuentes / v_fuentes else 0 end
         + 40 * least(1, v_plan / v_sol.monto);
  if v_fuentes = 0 then
    v_recs := v_recs || jsonb_build_object('texto', 'Declará de dónde salen tus fondos propios', 'puntos', 85);
  elsif v_sin_comp > 0 then
    v_recs := v_recs || jsonb_build_object('texto', 'Subí comprobantes de ' || v_sin_comp || ' fuente(s) de fondos', 'puntos', round(34.0 * v_sin_comp / v_fuentes));
  end if;
  if v_plan < v_sol.monto then
    v_recs := v_recs || jsonb_build_object('texto', 'Completá el plan de uso: falta asignar $' || replace(to_char(v_sol.monto - v_plan, 'FM999,999,999'), ',', '.'), 'puntos', round(40 - 40 * v_plan / v_sol.monto));
  end if;

  -- 7) Lotes (150): tenencia 50 + aptitud 50 + respaldo 50
  if v_lotes > 0 then
    v_lot := 50 * v_f_tenencia + 50 * v_f_aptitud + 50 * v_f_respaldo;
    if v_arr_corto is not null then
      v_recs := v_recs || jsonb_build_object('texto', 'Extendé el arriendo de ' || v_arr_corto || ' hasta cubrir el plazo del crédito', 'puntos', round(50 * 0.4 * v_ha_corto / v_ha_lotes));
    end if;
    if v_sin_poli > 0 then
      v_recs := v_recs || jsonb_build_object('texto', 'Marcá en el mapa la ubicación de ' || v_sin_poli || ' lote(s)', 'puntos', round(20.0 * v_sin_poli / v_lotes));
    end if;
    if v_sin_doc > 0 then
      v_recs := v_recs || jsonb_build_object('texto', 'Subí título o contrato de ' || v_sin_doc || ' lote(s)', 'puntos', round(24.0 * v_sin_doc / v_lotes));
    end if;
  elsif v_aplica_lotes then
    v_lot := 0;
    v_recs := v_recs || jsonb_build_object('texto', 'Cargá tus lotes: superficie, tenencia y ubicación', 'puntos', 75);
  end if;

  v_desglose := jsonb_build_object(
    'capacidad_financiera', jsonb_build_object('puntos', round(v_fin),  'max', 225),
    'proyecto',             jsonb_build_object('puntos', round(v_proy), 'max', 150),
    'experiencia',          jsonb_build_object('puntos', round(v_exp),  'max', 125),
    'riesgo',               jsonb_build_object('puntos', round(v_rie),  'max', 125),
    'cumplimiento',         jsonb_build_object('puntos', round(v_cum),  'max', 100),
    'transparencia',        jsonb_build_object('puntos', round(v_tra),  'max', 125)
  );
  v_suma := v_fin + v_proy + v_exp + v_rie + v_cum + v_tra;

  if v_aplica_lotes then
    v_desglose := v_desglose || jsonb_build_object('lotes', jsonb_build_object('puntos', round(v_lot), 'max', 150));
    v_total := round(v_suma + v_lot);
  else
    v_total := round(v_suma * 1000 / 850);   -- sin tierra: se reescala sobre los 6 pilares
  end if;

  v_total := greatest(0, least(1000, v_total));
  v_cat := case when v_total >= 800 then 'A' when v_total >= 650 then 'B' when v_total >= 500 then 'C' else 'D' end;

  insert into public.scores (solicitud_id, total, categoria, desglose, recomendaciones, calculado_at)
  values (v_sol.id, v_total, v_cat, v_desglose, v_recs, now())
  on conflict (solicitud_id) do update
    set total = excluded.total, categoria = excluded.categoria, desglose = excluded.desglose,
        recomendaciones = excluded.recomendaciones, calculado_at = excluded.calculado_at
  returning * into v_result;

  return v_result;
end;
$$;

-- Recalcular todos los scores con el motor nuevo
select public.calcular_score(id) from public.solicitudes;
