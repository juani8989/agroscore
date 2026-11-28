-- =====================================================================
-- AgroScore · Lotes: mismas reglas que el resto de los comprobantes
--   - El emprendedor / productor no puede marcar su lote como verificado.
--   - Cuando el banco verifica o rechaza un lote, queda en el historial.
-- (Va después de 20261128150000_lotes.sql)
-- =====================================================================

create trigger guarda_verif_lotes before insert or update on public.lotes
  for each row execute function public.trg_guarda_verificacion();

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
  elsif tg_table_name = 'lotes' then
    select id into v_sol from public.solicitudes where proyecto_id = new.proyecto_id order by created_at desc limit 1;
    v_item := 'Lote ' || new.nombre || ' (' || new.hectareas || ' ha, ' || new.tenencia::text || ')';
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

create trigger lotes_verif after update on public.lotes
  for each row execute function public.trg_verificacion_actividad();
