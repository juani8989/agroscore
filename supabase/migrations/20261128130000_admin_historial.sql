-- =====================================================================
-- AgroScore · Superadmin + historial de actividad
-- =====================================================================

-- ---------- Rol superadmin ----------
alter type public.rol_usuario add value if not exists 'superadmin';

-- Usamos rol::text para no depender de que el nuevo valor del enum esté commiteado.
create or replace function public.es_superadmin()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles where id = auth.uid() and rol::text = 'superadmin');
$$;

-- El superadmin tiene todos los permisos del banco (ver todo, verificar, decidir).
create or replace function public.es_banco()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles where id = auth.uid() and rol::text in ('banco', 'superadmin'));
$$;

-- Al registrarse uno sólo puede elegir banco o emprendedor (nunca superadmin).
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_rol text := coalesce(new.raw_user_meta_data ->> 'rol', 'emprendedor');
begin
  if v_rol not in ('banco', 'emprendedor') then v_rol := 'emprendedor'; end if;
  insert into public.profiles (id, rol, nombre, entidad)
  values (new.id, v_rol::public.rol_usuario, new.raw_user_meta_data ->> 'nombre', new.raw_user_meta_data ->> 'entidad');
  return new;
end;
$$;

-- El superadmin puede borrar datos de negocio
create policy "emp: borrar admin"  on public.emprendedores for delete to authenticated using ((select public.es_superadmin()));
create policy "emp: editar admin"  on public.emprendedores for update to authenticated using ((select public.es_superadmin()));
create policy "sol: borrar admin"  on public.solicitudes   for delete to authenticated using ((select public.es_superadmin()));
create policy "dec: borrar admin"  on public.decisiones    for delete to authenticated using ((select public.es_superadmin()));
create policy "perfil: editar admin" on public.profiles    for update to authenticated using ((select public.es_superadmin()));

-- =====================================================================
-- Historial de actividad (se llena solo, con triggers)
-- =====================================================================
create table public.actividad (
  id            bigint generated always as identity primary key,
  created_at    timestamptz not null default now(),
  actor_id      uuid references public.profiles (id) on delete set null,
  actor_nombre  text,
  accion        text not null,   -- solicitud_creada | decision_aprobada | decision_rechazada | decision_info_requerida | verificacion
  solicitud_id  uuid references public.solicitudes (id) on delete cascade,
  detalle       jsonb not null default '{}'::jsonb
);
create index on public.actividad (created_at desc);
create index on public.actividad (solicitud_id);

alter table public.actividad enable row level security;
create policy "act: ver" on public.actividad for select to authenticated
  using ((select public.es_banco()) or public.es_duenio_solicitud(solicitud_id));
grant select on public.actividad to authenticated;

create or replace function public.registrar_actividad(p_actor uuid, p_accion text, p_solicitud uuid, p_detalle jsonb)
returns void language plpgsql security definer set search_path = '' as $$
begin
  insert into public.actividad (actor_id, actor_nombre, accion, solicitud_id, detalle)
  values (
    p_actor,
    (select coalesce(nullif(p.nombre, ''), p.entidad) || coalesce(' · ' || p.entidad, '') from public.profiles p where p.id = p_actor),
    p_accion, p_solicitud, coalesce(p_detalle, '{}'::jsonb)
  );
end;
$$;

-- Decisiones del banco
create or replace function public.trg_decision_actividad()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform public.registrar_actividad(
    coalesce(auth.uid(), new.banco_id), 'decision_' || new.resultado::text, new.solicitud_id,
    jsonb_build_object('tasa_anual', new.tasa_anual, 'plazo_meses', new.plazo_meses, 'comentario', new.comentario));
  return new;
end;
$$;
create trigger decision_actividad after insert on public.decisiones
  for each row execute function public.trg_decision_actividad();

-- Nuevas solicitudes
create or replace function public.trg_solicitud_actividad()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform public.registrar_actividad(auth.uid(), 'solicitud_creada', new.id,
    jsonb_build_object('monto', new.monto, 'plazo_meses', new.plazo_meses, 'destino', new.destino));
  return new;
end;
$$;
create trigger solicitud_actividad after insert on public.solicitudes
  for each row execute function public.trg_solicitud_actividad();

-- Verificación de comprobantes (fondos, antecedentes, rendiciones)
create or replace function public.trg_verificacion_actividad()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_sol uuid;
  v_item text;
begin
  if new.estado_verificacion is not distinct from old.estado_verificacion then return new; end if;

  if tg_table_name = 'origen_fondos' then
    select id into v_sol from public.solicitudes where proyecto_id = new.proyecto_id order by created_at desc limit 1;
    v_item := coalesce(new.descripcion, new.fuente::text) || ' ($' || new.monto || ')';
  elsif tg_table_name = 'antecedentes' then
    select s.id into v_sol from public.solicitudes s join public.proyectos p on p.id = s.proyecto_id
      where p.emprendedor_id = new.emprendedor_id order by s.created_at desc limit 1;
    v_item := 'Campaña ' || new.campania;
  else
    select pu.solicitud_id into v_sol from public.plan_uso_fondos pu where pu.id = new.plan_item_id;
    v_item := 'Rendición $' || new.monto_ejecutado;
  end if;

  perform public.registrar_actividad(auth.uid(), 'verificacion', v_sol,
    jsonb_build_object('tabla', tg_table_name, 'item', v_item,
                       'de', old.estado_verificacion::text, 'a', new.estado_verificacion::text));
  return new;
end;
$$;
create trigger origen_fondos_verif after update on public.origen_fondos
  for each row execute function public.trg_verificacion_actividad();
create trigger antecedentes_verif after update on public.antecedentes
  for each row execute function public.trg_verificacion_actividad();
create trigger rendiciones_verif after update on public.rendiciones
  for each row execute function public.trg_verificacion_actividad();

-- =====================================================================
-- Funciones de administración (sólo superadmin)
-- =====================================================================
create or replace function public.exigir_superadmin()
returns void language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.es_superadmin() then raise exception 'Sólo un superadmin puede hacer esto'; end if;
end;
$$;

create or replace function public.admin_usuarios()
returns table (
  id uuid, email text, rol text, nombre text, entidad text,
  created_at timestamptz, last_sign_in_at timestamptz, bloqueado boolean,
  emprendedor_id uuid, emprendedor_nombre text, solicitudes bigint, decisiones bigint
)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.exigir_superadmin();
  return query
  select u.id, u.email::text, p.rol::text, p.nombre, p.entidad,
         u.created_at, u.last_sign_in_at, (u.banned_until is not null and u.banned_until > now()),
         e.id, e.nombre,
         (select count(*) from public.solicitudes s join public.proyectos pr on pr.id = s.proyecto_id where pr.emprendedor_id = e.id),
         (select count(*) from public.decisiones d where d.banco_id = u.id)
  from auth.users u
  join public.profiles p on p.id = u.id
  left join public.emprendedores e on e.user_id = u.id
  order by p.rol::text desc, u.created_at;
end;
$$;

create or replace function public.admin_crear_usuario(
  p_email text, p_password text, p_rol text, p_nombre text default null,
  p_entidad text default null, p_emprendedor_id uuid default null
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare uid uuid := gen_random_uuid();
begin
  perform public.exigir_superadmin();
  if p_rol not in ('banco', 'emprendedor', 'superadmin') then raise exception 'Rol inválido'; end if;
  if length(coalesce(p_password, '')) < 6 then raise exception 'La contraseña debe tener al menos 6 caracteres'; end if;
  if exists (select 1 from auth.users where lower(email) = lower(p_email)) then raise exception 'Ya existe un usuario con ese email'; end if;

  insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
    raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
    confirmation_token, email_change, email_change_token_new, recovery_token)
  values ('00000000-0000-0000-0000-000000000000', uid, 'authenticated', 'authenticated', lower(p_email),
    extensions.crypt(p_password, extensions.gen_salt('bf')), now(),
    '{"provider":"email","providers":["email"]}',
    jsonb_build_object('nombre', p_nombre, 'entidad', p_entidad),
    now(), now(), '', '', '', '');
  insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
  values (gen_random_uuid(), uid, uid::text,
    jsonb_build_object('sub', uid::text, 'email', lower(p_email), 'email_verified', true),
    'email', now(), now(), now());

  update public.profiles set rol = p_rol::public.rol_usuario, nombre = p_nombre, entidad = p_entidad where id = uid;
  if p_emprendedor_id is not null then
    update public.emprendedores set user_id = uid where id = p_emprendedor_id;
  end if;
  return uid;
end;
$$;

create or replace function public.admin_cambiar_password(p_user uuid, p_password text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform public.exigir_superadmin();
  if length(coalesce(p_password, '')) < 6 then raise exception 'La contraseña debe tener al menos 6 caracteres'; end if;
  update auth.users set encrypted_password = extensions.crypt(p_password, extensions.gen_salt('bf')), updated_at = now()
  where id = p_user;
end;
$$;

create or replace function public.admin_actualizar_usuario(p_user uuid, p_rol text, p_nombre text, p_entidad text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform public.exigir_superadmin();
  if p_rol not in ('banco', 'emprendedor', 'superadmin') then raise exception 'Rol inválido'; end if;
  if p_user = auth.uid() and p_rol <> 'superadmin' then raise exception 'No podés quitarte el rol de superadmin a vos mismo'; end if;
  update public.profiles set rol = p_rol::public.rol_usuario, nombre = p_nombre, entidad = p_entidad where id = p_user;
end;
$$;

create or replace function public.admin_bloquear(p_user uuid, p_bloquear boolean)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform public.exigir_superadmin();
  if p_user = auth.uid() then raise exception 'No podés bloquearte a vos mismo'; end if;
  update auth.users set banned_until = case when p_bloquear then 'infinity'::timestamptz else null end where id = p_user;
end;
$$;

create or replace function public.admin_vincular_emprendedor(p_user uuid, p_emprendedor_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform public.exigir_superadmin();
  update public.emprendedores set user_id = null where user_id = p_user;
  if p_emprendedor_id is not null then
    update public.emprendedores set user_id = p_user where id = p_emprendedor_id;
  end if;
end;
$$;

create or replace function public.admin_eliminar_usuario(p_user uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform public.exigir_superadmin();
  if p_user = auth.uid() then raise exception 'No podés eliminarte a vos mismo'; end if;
  delete from auth.users where id = p_user;   -- profiles se borra en cascada; emprendedores.user_id queda en null
end;
$$;

revoke execute on function public.admin_usuarios(), public.admin_crear_usuario(text, text, text, text, text, uuid),
  public.admin_cambiar_password(uuid, text), public.admin_actualizar_usuario(uuid, text, text, text),
  public.admin_bloquear(uuid, boolean), public.admin_vincular_emprendedor(uuid, uuid),
  public.admin_eliminar_usuario(uuid), public.registrar_actividad(uuid, text, uuid, jsonb) from public, anon;
grant execute on function public.admin_usuarios(), public.admin_crear_usuario(text, text, text, text, text, uuid),
  public.admin_cambiar_password(uuid, text), public.admin_actualizar_usuario(uuid, text, text, text),
  public.admin_bloquear(uuid, boolean), public.admin_vincular_emprendedor(uuid, uuid),
  public.admin_eliminar_usuario(uuid) to authenticated;
