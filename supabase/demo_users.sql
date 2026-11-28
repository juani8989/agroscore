-- =====================================================================
-- AgroScore · Cuentas demo
-- Correr en el SQL Editor de Supabase DESPUÉS de la migración y el seed.
-- Reemplazá :PASSWORD por la contraseña demo (la tiene el equipo, no se commitea).
--   banco.demo@agroscore.app        → rol banco (ve el ranking completo)
--   emprendedor.demo@agroscore.app  → rol emprendedor, vinculado a "Ramiro Acosta"
--   admin.demo@agroscore.app        → rol superadmin (requiere la migración admin_historial)
-- Es idempotente: si la cuenta ya existe, sólo actualiza la contraseña.
-- =====================================================================
do $$
declare
  v_password text := ':PASSWORD';
  r record;
  uid uuid;
begin
  if v_password = ':PASSWORD' then
    raise exception 'Reemplazá :PASSWORD por la contraseña demo antes de correr el script';
  end if;

  for r in
    select * from (values
      ('banco.demo@agroscore.app',       '{"rol":"banco","nombre":"Analista Demo","entidad":"Banco del Campo"}'::jsonb, null::text),
      ('emprendedor.demo@agroscore.app', '{"rol":"emprendedor","nombre":"Ramiro Acosta"}'::jsonb,                        'Ramiro Acosta'),
      ('admin.demo@agroscore.app',       '{"rol":"superadmin","nombre":"Equipo AgroScore"}'::jsonb,                     null)
    ) as t(email, meta, emprendedor)
  loop
    select id into uid from auth.users where email = r.email;

    if uid is null then
      uid := gen_random_uuid();
      insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
        raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
        confirmation_token, email_change, email_change_token_new, recovery_token)
      values ('00000000-0000-0000-0000-000000000000', uid, 'authenticated', 'authenticated', r.email,
        extensions.crypt(v_password, extensions.gen_salt('bf')), now(),
        '{"provider":"email","providers":["email"]}', r.meta, now(), now(), '', '', '', '');
      insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
      values (gen_random_uuid(), uid, uid::text,
        jsonb_build_object('sub', uid::text, 'email', r.email, 'email_verified', true),
        'email', now(), now(), now());
    else
      update auth.users set encrypted_password = extensions.crypt(v_password, extensions.gen_salt('bf')) where id = uid;
    end if;

    -- El trigger de alta sólo acepta banco/emprendedor: el rol final se fija acá
    update public.profiles set rol = (r.meta ->> 'rol')::public.rol_usuario, nombre = r.meta ->> 'nombre',
      entidad = r.meta ->> 'entidad' where id = uid;

    if r.emprendedor is not null then
      update public.emprendedores set user_id = uid where nombre = r.emprendedor;
    end if;
  end loop;
end $$;
