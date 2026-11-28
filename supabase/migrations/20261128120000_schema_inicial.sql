-- =====================================================================
-- AgroScore · Esquema inicial
-- Emprendedores del agro cargan su historia (para atrás), su situación
-- (presente) y su propuesta (para adelante). Bancos/inversores ven un
-- ranking por score y constatan cada dato con comprobantes.
-- =====================================================================

-- ---------- Tipos ----------
create type public.rol_usuario as enum ('emprendedor', 'banco');

-- Declarado → Con comprobante → Verificado (o Rechazado por el banco)
create type public.estado_verificacion as enum ('declarado', 'con_comprobante', 'verificado', 'rechazado');

create type public.estado_solicitud as enum ('pendiente', 'en_revision', 'info_requerida', 'aprobada', 'rechazada');

create type public.actividad_agro as enum (
  'agricultura', 'ganaderia', 'tambo', 'frutihorticultura',
  'avicultura', 'apicultura', 'forestal', 'agtech', 'otra'
);

create type public.fuente_fondos as enum (
  'ahorros', 'venta_cosecha', 'venta_hacienda', 'herencia',
  'socio_inversor', 'prestamo', 'subsidio', 'otro'
);

create type public.resultado_campania as enum ('exitoso', 'regular', 'perdida');

-- ---------- Perfiles (1:1 con auth.users) ----------
create table public.profiles (
  id          uuid primary key references auth.users (id) on delete cascade,
  rol         public.rol_usuario not null default 'emprendedor',
  nombre      text,
  entidad     text,               -- nombre del banco / fondo (si rol = banco)
  created_at  timestamptz not null default now()
);

-- ---------- Emprendedor ----------
-- user_id es opcional para poder cargar datos de demo sin usuario.
create table public.emprendedores (
  id                 uuid primary key default gen_random_uuid(),
  user_id            uuid unique references auth.users (id) on delete set null,
  nombre             text not null,
  cuit               text,
  provincia          text,
  localidad          text,
  anios_experiencia  int not null default 0 check (anios_experiencia >= 0),
  formacion          text,
  descripcion        text,
  created_at         timestamptz not null default now()
);

-- ---------- Para atrás: trayectoria ----------
create table public.antecedentes (
  id                   uuid primary key default gen_random_uuid(),
  emprendedor_id       uuid not null references public.emprendedores (id) on delete cascade,
  campania             text not null,              -- ej. "2024/25"
  actividad            public.actividad_agro not null,
  descripcion          text,
  resultado            public.resultado_campania not null,
  credito_monto        numeric(14,2),              -- si tomó crédito esa campaña
  credito_devuelto     boolean,
  comprobante_path     text,                       -- ruta en Storage (bucket comprobantes)
  estado_verificacion  public.estado_verificacion not null default 'declarado',
  created_at           timestamptz not null default now()
);

-- ---------- Presente + propuesta: proyecto ----------
create table public.proyectos (
  id                   uuid primary key default gen_random_uuid(),
  emprendedor_id       uuid not null references public.emprendedores (id) on delete cascade,
  nombre               text not null,
  actividad            public.actividad_agro not null,
  hectareas            numeric(10,2),
  tiene_riego          boolean not null default false,
  tiene_seguro         boolean not null default false,
  ingresos_anuales     numeric(14,2) not null default 0,
  deudas_actuales      numeric(14,2) not null default 0,
  capital_propio       numeric(14,2) not null default 0,
  propuesta            text,                       -- qué propone a futuro
  proyeccion_ingresos  numeric(14,2),              -- ingresos esperados con el financiamiento
  created_at           timestamptz not null default now()
);

-- ---------- Para atrás: de dónde salen los fondos propios ----------
create table public.origen_fondos (
  id                   uuid primary key default gen_random_uuid(),
  proyecto_id          uuid not null references public.proyectos (id) on delete cascade,
  fuente               public.fuente_fondos not null,
  descripcion          text,
  monto                numeric(14,2) not null check (monto >= 0),
  fecha                date,
  comprobante_path     text,
  estado_verificacion  public.estado_verificacion not null default 'declarado',
  created_at           timestamptz not null default now()
);

-- ---------- Solicitud de financiamiento ----------
create table public.solicitudes (
  id           uuid primary key default gen_random_uuid(),
  proyecto_id  uuid not null references public.proyectos (id) on delete cascade,
  monto        numeric(14,2) not null check (monto > 0),
  plazo_meses  int not null check (plazo_meses > 0),
  destino      text,
  estado       public.estado_solicitud not null default 'pendiente',
  created_at   timestamptz not null default now()
);

-- ---------- Para adelante: plan de uso de fondos (por hitos) ----------
create table public.plan_uso_fondos (
  id              uuid primary key default gen_random_uuid(),
  solicitud_id    uuid not null references public.solicitudes (id) on delete cascade,
  hito_orden      int not null default 1,
  concepto        text not null,
  monto           numeric(14,2) not null check (monto >= 0),
  fecha_estimada  date,
  created_at      timestamptz not null default now()
);

-- ---------- Rendición de cada hito (post-desembolso) ----------
create table public.rendiciones (
  id                   uuid primary key default gen_random_uuid(),
  plan_item_id         uuid not null references public.plan_uso_fondos (id) on delete cascade,
  monto_ejecutado      numeric(14,2) not null check (monto_ejecutado >= 0),
  fecha                date not null default current_date,
  comprobante_path     text,
  estado_verificacion  public.estado_verificacion not null default 'con_comprobante',
  comentario           text,
  created_at           timestamptz not null default now()
);

-- ---------- Score (uno por solicitud) ----------
create table public.scores (
  solicitud_id     uuid primary key references public.solicitudes (id) on delete cascade,
  total            int not null check (total between 0 and 1000),
  categoria        char(1) not null check (categoria in ('A','B','C','D')),
  desglose         jsonb not null,     -- puntos por pilar
  recomendaciones  jsonb not null default '[]'::jsonb,
  calculado_at     timestamptz not null default now()
);

-- ---------- Decisión del banco ----------
create table public.decisiones (
  id            uuid primary key default gen_random_uuid(),
  solicitud_id  uuid not null references public.solicitudes (id) on delete cascade,
  banco_id      uuid not null references public.profiles (id) on delete cascade,
  resultado     public.estado_solicitud not null check (resultado in ('aprobada','rechazada','info_requerida')),
  tasa_anual    numeric(6,2),
  plazo_meses   int,
  comentario    text,
  created_at    timestamptz not null default now()
);

-- ---------- Índices ----------
create index on public.antecedentes (emprendedor_id);
create index on public.proyectos (emprendedor_id);
create index on public.origen_fondos (proyecto_id);
create index on public.solicitudes (proyecto_id);
create index on public.plan_uso_fondos (solicitud_id);
create index on public.rendiciones (plan_item_id);
create index on public.decisiones (solicitud_id);
create index on public.scores (total desc);

-- =====================================================================
-- Helpers de permisos
-- =====================================================================
create or replace function public.es_banco()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles where id = auth.uid() and rol = 'banco');
$$;

create or replace function public.es_duenio_emprendedor(p_emprendedor_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.emprendedores where id = p_emprendedor_id and user_id = auth.uid());
$$;

create or replace function public.es_duenio_proyecto(p_proyecto_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.proyectos p
    join public.emprendedores e on e.id = p.emprendedor_id
    where p.id = p_proyecto_id and e.user_id = auth.uid()
  );
$$;

create or replace function public.es_duenio_solicitud(p_solicitud_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.solicitudes s
    join public.proyectos p on p.id = s.proyecto_id
    join public.emprendedores e on e.id = p.emprendedor_id
    where s.id = p_solicitud_id and e.user_id = auth.uid()
  );
$$;

create or replace function public.es_duenio_plan_item(p_plan_item_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.plan_uso_fondos pu
    where pu.id = p_plan_item_id and public.es_duenio_solicitud(pu.solicitud_id)
  );
$$;

-- Perfil automático al registrarse. El rol se pasa en options.data.rol del signUp.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, rol, nombre, entidad)
  values (
    new.id,
    coalesce((new.raw_user_meta_data ->> 'rol')::public.rol_usuario, 'emprendedor'),
    new.raw_user_meta_data ->> 'nombre',
    new.raw_user_meta_data ->> 'entidad'
  );
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- =====================================================================
-- Motor de score (0 a 1000)
--   Capacidad financiera   250  deuda/ingresos + capital propio vs monto
--   Proyecto productivo    200  escala, propuesta, proyección vs monto
--   Experiencia            150  años en el agro + formación
--   Riesgo clima/zona      150  riego + seguro
--   Cumplimiento           100  CUIT + créditos anteriores devueltos
--   Transparencia          150  fondos con comprobante/verificados + plan de uso completo
-- Categoría: A >= 800 · B >= 650 · C >= 500 · D < 500
-- =====================================================================
create or replace function public.calcular_score(p_solicitud_id uuid)
returns public.scores
language plpgsql security definer set search_path = '' as $$
declare
  v_sol      public.solicitudes;
  v_pro      public.proyectos;
  v_emp      public.emprendedores;
  v_fin      numeric; v_proy numeric; v_exp numeric; v_rie numeric; v_cum numeric; v_tra numeric;
  v_ratio    numeric;
  v_cred_tot int; v_cred_dev int;
  v_fuentes  int; v_peso_fuentes numeric; v_sin_comp int;
  v_plan     numeric;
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

  -- 1) Capacidad financiera (250)
  v_ratio := case when v_pro.ingresos_anuales > 0 then v_pro.deudas_actuales / v_pro.ingresos_anuales else 1 end;
  v_fin := 150 * greatest(0, 1 - v_ratio)
         + 100 * least(1, (v_pro.capital_propio / v_sol.monto) / 0.5);
  if v_ratio > 0.5 then
    v_recs := v_recs || jsonb_build_object('texto', 'Bajá tu nivel de deuda: hoy es el ' || round(v_ratio * 100) || '% de tus ingresos', 'puntos', round(150 * least(v_ratio, 1) - 75));
  end if;
  if v_pro.capital_propio < v_sol.monto * 0.5 then
    v_recs := v_recs || jsonb_build_object('texto', 'Aportá más capital propio (ideal: 50% del monto pedido)', 'puntos', round(100 - 100 * (v_pro.capital_propio / v_sol.monto) / 0.5));
  end if;

  -- 2) Proyecto productivo (200)
  v_proy := 80 * least(1, coalesce(v_pro.hectareas, 0) / 300)
          + case when length(coalesce(v_pro.propuesta, '')) >= 50 then 60 else 0 end
          + 60 * least(1, coalesce(v_pro.proyeccion_ingresos, 0) / (v_sol.monto * 1.3));
  if length(coalesce(v_pro.propuesta, '')) < 50 then
    v_recs := v_recs || jsonb_build_object('texto', 'Detallá tu propuesta a futuro: qué vas a producir y cómo devolvés el crédito', 'puntos', 60);
  end if;

  -- 3) Experiencia (150)
  v_exp := 100 * least(1, v_emp.anios_experiencia / 10.0)
         + case when coalesce(v_emp.formacion, '') <> '' then 50 else 0 end;
  if coalesce(v_emp.formacion, '') = '' then
    v_recs := v_recs || jsonb_build_object('texto', 'Cargá tu formación (cursos, carrera, capacitaciones INTA)', 'puntos', 50);
  end if;

  -- 4) Riesgo climático / zona (150)
  v_rie := case when v_pro.tiene_riego then 75 else 0 end
         + case when v_pro.tiene_seguro then 75 else 0 end;
  if not v_pro.tiene_seguro then
    v_recs := v_recs || jsonb_build_object('texto', 'Contratá un seguro agrícola', 'puntos', 75);
  end if;
  if not v_pro.tiene_riego then
    v_recs := v_recs || jsonb_build_object('texto', 'Sumá riego o cobertura ante sequía', 'puntos', 75);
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

  -- 6) Transparencia (150)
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
  v_tra := case when v_fuentes > 0 then 100 * v_peso_fuentes / v_fuentes else 0 end
         + 50 * least(1, v_plan / v_sol.monto);
  if v_fuentes = 0 then
    v_recs := v_recs || jsonb_build_object('texto', 'Declará de dónde salen tus fondos propios', 'puntos', 100);
  elsif v_sin_comp > 0 then
    v_recs := v_recs || jsonb_build_object('texto', 'Subí comprobantes de ' || v_sin_comp || ' fuente(s) de fondos', 'puntos', round(40.0 * v_sin_comp / v_fuentes + 0));
  end if;
  if v_plan < v_sol.monto then
    v_recs := v_recs || jsonb_build_object('texto', 'Completá el plan de uso: falta asignar $' || replace(to_char(v_sol.monto - v_plan, 'FM999,999,999'), ',', '.'), 'puntos', round(50 - 50 * v_plan / v_sol.monto));
  end if;

  v_total := round(v_fin + v_proy + v_exp + v_rie + v_cum + v_tra);
  v_total := greatest(0, least(1000, v_total));
  v_cat := case when v_total >= 800 then 'A' when v_total >= 650 then 'B' when v_total >= 500 then 'C' else 'D' end;

  insert into public.scores (solicitud_id, total, categoria, desglose, recomendaciones, calculado_at)
  values (
    v_sol.id, v_total, v_cat,
    jsonb_build_object(
      'capacidad_financiera', jsonb_build_object('puntos', round(v_fin), 'max', 250),
      'proyecto',             jsonb_build_object('puntos', round(v_proy), 'max', 200),
      'experiencia',          jsonb_build_object('puntos', round(v_exp), 'max', 150),
      'riesgo',               jsonb_build_object('puntos', round(v_rie), 'max', 150),
      'cumplimiento',         jsonb_build_object('puntos', round(v_cum), 'max', 100),
      'transparencia',        jsonb_build_object('puntos', round(v_tra), 'max', 150)
    ),
    v_recs, now()
  )
  on conflict (solicitud_id) do update
    set total = excluded.total, categoria = excluded.categoria, desglose = excluded.desglose,
        recomendaciones = excluded.recomendaciones, calculado_at = excluded.calculado_at
  returning * into v_result;

  return v_result;
end;
$$;

-- Vista para el ranking del banco
create or replace view public.ranking with (security_invoker = true) as
select
  s.id            as solicitud_id,
  e.id            as emprendedor_id,
  e.nombre        as emprendedor,
  e.provincia,
  p.nombre        as proyecto,
  p.actividad,
  p.hectareas,
  s.monto,
  s.plazo_meses,
  s.estado,
  sc.total        as score,
  sc.categoria,
  sc.desglose,
  s.created_at
from public.solicitudes s
join public.proyectos p     on p.id = s.proyecto_id
join public.emprendedores e on e.id = p.emprendedor_id
left join public.scores sc  on sc.solicitud_id = s.id;

-- =====================================================================
-- Row Level Security
--   Emprendedor: ve y edita lo suyo.
--   Banco: ve todo, decide y verifica comprobantes.
-- =====================================================================
alter table public.profiles        enable row level security;
alter table public.emprendedores   enable row level security;
alter table public.antecedentes    enable row level security;
alter table public.proyectos       enable row level security;
alter table public.origen_fondos   enable row level security;
alter table public.solicitudes     enable row level security;
alter table public.plan_uso_fondos enable row level security;
alter table public.rendiciones     enable row level security;
alter table public.scores          enable row level security;
alter table public.decisiones      enable row level security;

-- profiles
create policy "perfil: ver propio o banco"   on public.profiles for select to authenticated using (id = (select auth.uid()) or (select public.es_banco()));
create policy "perfil: editar propio"        on public.profiles for update to authenticated using (id = (select auth.uid())) with check (id = (select auth.uid()));

-- emprendedores
create policy "emp: ver"      on public.emprendedores for select to authenticated using (user_id = (select auth.uid()) or (select public.es_banco()));
create policy "emp: crear"    on public.emprendedores for insert to authenticated with check (user_id = (select auth.uid()));
create policy "emp: editar"   on public.emprendedores for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- antecedentes
create policy "ant: ver"      on public.antecedentes for select to authenticated using (public.es_duenio_emprendedor(emprendedor_id) or (select public.es_banco()));
create policy "ant: crear"    on public.antecedentes for insert to authenticated with check (public.es_duenio_emprendedor(emprendedor_id));
create policy "ant: editar"   on public.antecedentes for update to authenticated using (public.es_duenio_emprendedor(emprendedor_id) or (select public.es_banco()));
create policy "ant: borrar"   on public.antecedentes for delete to authenticated using (public.es_duenio_emprendedor(emprendedor_id));

-- proyectos
create policy "pro: ver"      on public.proyectos for select to authenticated using (public.es_duenio_emprendedor(emprendedor_id) or (select public.es_banco()));
create policy "pro: crear"    on public.proyectos for insert to authenticated with check (public.es_duenio_emprendedor(emprendedor_id));
create policy "pro: editar"   on public.proyectos for update to authenticated using (public.es_duenio_emprendedor(emprendedor_id));
create policy "pro: borrar"   on public.proyectos for delete to authenticated using (public.es_duenio_emprendedor(emprendedor_id));

-- origen_fondos (el banco puede editar para marcar verificado/rechazado)
create policy "ori: ver"      on public.origen_fondos for select to authenticated using (public.es_duenio_proyecto(proyecto_id) or (select public.es_banco()));
create policy "ori: crear"    on public.origen_fondos for insert to authenticated with check (public.es_duenio_proyecto(proyecto_id));
create policy "ori: editar"   on public.origen_fondos for update to authenticated using (public.es_duenio_proyecto(proyecto_id) or (select public.es_banco()));
create policy "ori: borrar"   on public.origen_fondos for delete to authenticated using (public.es_duenio_proyecto(proyecto_id));

-- solicitudes (el banco puede cambiar el estado)
create policy "sol: ver"      on public.solicitudes for select to authenticated using (public.es_duenio_proyecto(proyecto_id) or (select public.es_banco()));
create policy "sol: crear"    on public.solicitudes for insert to authenticated with check (public.es_duenio_proyecto(proyecto_id));
create policy "sol: editar"   on public.solicitudes for update to authenticated using (public.es_duenio_proyecto(proyecto_id) or (select public.es_banco()));

-- plan_uso_fondos
create policy "plan: ver"     on public.plan_uso_fondos for select to authenticated using (public.es_duenio_solicitud(solicitud_id) or (select public.es_banco()));
create policy "plan: crear"   on public.plan_uso_fondos for insert to authenticated with check (public.es_duenio_solicitud(solicitud_id));
create policy "plan: editar"  on public.plan_uso_fondos for update to authenticated using (public.es_duenio_solicitud(solicitud_id));
create policy "plan: borrar"  on public.plan_uso_fondos for delete to authenticated using (public.es_duenio_solicitud(solicitud_id));

-- rendiciones
create policy "ren: ver"      on public.rendiciones for select to authenticated using (public.es_duenio_plan_item(plan_item_id) or (select public.es_banco()));
create policy "ren: crear"    on public.rendiciones for insert to authenticated with check (public.es_duenio_plan_item(plan_item_id));
create policy "ren: editar"   on public.rendiciones for update to authenticated using (public.es_duenio_plan_item(plan_item_id) or (select public.es_banco()));

-- scores (se escriben sólo vía calcular_score, que es security definer)
create policy "score: ver"    on public.scores for select to authenticated using (public.es_duenio_solicitud(solicitud_id) or (select public.es_banco()));

-- decisiones
create policy "dec: ver"      on public.decisiones for select to authenticated using (public.es_duenio_solicitud(solicitud_id) or (select public.es_banco()));
create policy "dec: crear"    on public.decisiones for insert to authenticated with check ((select public.es_banco()) and banco_id = (select auth.uid()));

grant execute on function public.calcular_score(uuid) to authenticated;

-- Permisos de la Data API (el proyecto no da acceso automático a tablas nuevas).
-- RLS sigue decidiendo qué filas ve cada uno.
grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant select on public.ranking to authenticated;
grant usage on all sequences in schema public to authenticated;

-- =====================================================================
-- Storage: bucket privado para comprobantes
--   Cada emprendedor sube a la carpeta <su user id>/...
--   Los bancos pueden leer todo.
-- =====================================================================
insert into storage.buckets (id, name, public) values ('comprobantes', 'comprobantes', false)
on conflict (id) do nothing;

create policy "comp: subir propio" on storage.objects for insert to authenticated
  with check (bucket_id = 'comprobantes' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "comp: ver propio o banco" on storage.objects for select to authenticated
  using (bucket_id = 'comprobantes' and ((storage.foldername(name))[1] = (select auth.uid())::text or (select public.es_banco())));

create policy "comp: borrar propio" on storage.objects for delete to authenticated
  using (bucket_id = 'comprobantes' and (storage.foldername(name))[1] = (select auth.uid())::text);
