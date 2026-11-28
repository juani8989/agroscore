-- =====================================================================
-- AgroScore · Perfil de inversor
-- Quién es el banco / fondo / inversor y qué busca financiar.
-- Con esto la app le recomienda las solicitudes que coinciden con su perfil.
-- =====================================================================
create table public.perfil_inversor (
  id                  uuid primary key references public.profiles (id) on delete cascade,
  tipo                text not null default 'banco' check (tipo in ('banco', 'fondo', 'inversor_individual', 'cooperativa', 'otro')),
  descripcion         text,
  capital_disponible  numeric(16,2),
  monto_min           numeric(14,2),
  monto_max           numeric(14,2),
  plazo_max_meses     int check (plazo_max_meses is null or plazo_max_meses > 0),
  score_min           int not null default 0 check (score_min between 0 and 1000),
  tasa_objetivo       numeric(6,2),
  actividades         text[] not null default '{}',   -- vacío = todas
  provincias          text[] not null default '{}',   -- vacío = todas
  tamanios            text[] not null default '{}',   -- pequeno | mediano | grande; vacío = todos
  solo_verificados    boolean not null default false, -- sólo solicitudes con fondos verificados
  updated_at          timestamptz not null default now()
);

alter table public.perfil_inversor enable row level security;

create policy "pinv: ver propio o admin" on public.perfil_inversor for select to authenticated
  using (id = (select auth.uid()) or (select public.es_superadmin()));
create policy "pinv: crear propio" on public.perfil_inversor for insert to authenticated
  with check (id = (select auth.uid()) and (select public.es_banco()));
create policy "pinv: editar propio" on public.perfil_inversor for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

grant select, insert, update on public.perfil_inversor to authenticated;

-- Perfil de ejemplo para el banco demo
insert into public.perfil_inversor (id, tipo, descripcion, capital_disponible, monto_min, monto_max, plazo_max_meses, score_min, tasa_objetivo, actividades, provincias)
select p.id, 'banco',
       'Banca agropecuaria regional. Financiamos capital de trabajo, maquinaria e infraestructura productiva.',
       500000000, 10000000, 100000000, 48, 650, 36,
       '{agricultura,ganaderia,tambo,frutihorticultura,forestal}', '{}'
from public.profiles p join auth.users u on u.id = p.id
where u.email = 'banco.demo@agroscore.app'
on conflict (id) do nothing;
