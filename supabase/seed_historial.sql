-- =====================================================================
-- AgroScore · Historial de demo
-- Decisiones y verificaciones de ejemplo hechas por banco.demo@agroscore.app,
-- para que el historial y la cartera del banco no arranquen vacíos.
-- Correr después de la migración admin_historial y de crear las cuentas demo.
-- =====================================================================
do $$
declare
  v_banco uuid := (select id from auth.users where email = 'banco.demo@agroscore.app');
  r record;
begin
  if v_banco is null then raise exception 'Primero creá banco.demo@agroscore.app (demo_users.sql)'; end if;

  for r in
    select * from (values
      ('Valentina Ruiz',          'aprobada',       36.0, 24, 'Excelente trazabilidad: todos los fondos verificados.',                         interval '3 hours 10 minutes'),
      ('Martina Ferreyra',        'aprobada',       34.5, 24, 'Cliente con historial impecable. Se aprueba a tasa preferencial.',             interval '2 hours 40 minutes'),
      ('Forestal Misionera SA',   'aprobada',       33.0, 48, 'Aprobado con desembolso por hitos según plan de forestación.',                 interval '1 hour 55 minutes'),
      ('Héctor Giménez',          'info_requerida', null, null, 'Necesitamos el boleto de venta del algodón y el contrato del préstamo de la cooperativa.', interval '1 hour 20 minutes'),
      ('Pedro Maidana',           'info_requerida', null, null, 'Falta plan de uso completo y comprobante de la venta del vehículo.',     interval '50 minutes'),
      ('Joaquín Sosa',            'rechazada',      null, null, 'Crédito 2022/23 sin devolver y deuda del 82% de los ingresos.',           interval '25 minutes')
    ) as t(emprendedor, resultado, tasa, plazo, comentario, hace)
  loop
    insert into public.decisiones (solicitud_id, banco_id, resultado, tasa_anual, plazo_meses, comentario, created_at)
    select s.id, v_banco, r.resultado::public.estado_solicitud, r.tasa, r.plazo, r.comentario, now() - r.hace
    from public.solicitudes s
    join public.proyectos p on p.id = s.proyecto_id
    join public.emprendedores e on e.id = p.emprendedor_id
    where e.nombre = r.emprendedor
      and not exists (select 1 from public.decisiones d where d.solicitud_id = s.id);

    update public.solicitudes s set estado = r.resultado::public.estado_solicitud
    from public.proyectos p, public.emprendedores e
    where p.id = s.proyecto_id and e.id = p.emprendedor_id and e.nombre = r.emprendedor;
  end loop;

  -- El trigger registró la actividad con la hora actual: la alineamos con la fecha de cada decisión
  update public.actividad a set created_at = d.created_at
  from public.decisiones d
  where a.solicitud_id = d.solicitud_id and a.accion = 'decision_' || d.resultado::text;
end $$;
