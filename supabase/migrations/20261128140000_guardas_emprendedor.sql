-- =====================================================================
-- AgroScore · Guardas para que el emprendedor no pueda "auto-aprobarse"
-- RLS deja que el dueño edite sus filas; estos triggers limitan QUÉ columnas
-- puede cambiar: la verificación y la decisión son sólo del banco.
-- =====================================================================

-- Sólo banco/superadmin pueden marcar algo como verificado o rechazado
create or replace function public.trg_guarda_verificacion()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or public.es_banco() then return new; end if;   -- seed / servidor / banco
  if tg_op = 'INSERT' then
    if new.estado_verificacion in ('verificado', 'rechazado') then
      new.estado_verificacion := case when new.comprobante_path is not null then 'con_comprobante' else 'declarado' end;
    end if;
  elsif new.estado_verificacion is distinct from old.estado_verificacion
        and new.estado_verificacion in ('verificado', 'rechazado') then
    raise exception 'Sólo el banco puede verificar o rechazar comprobantes';
  end if;
  return new;
end;
$$;

create trigger guarda_verif_fondos before insert or update on public.origen_fondos
  for each row execute function public.trg_guarda_verificacion();
create trigger guarda_verif_antecedentes before insert or update on public.antecedentes
  for each row execute function public.trg_guarda_verificacion();
create trigger guarda_verif_rendiciones before insert or update on public.rendiciones
  for each row execute function public.trg_guarda_verificacion();

-- El emprendedor sólo puede dejar su solicitud en pendiente / en revisión (p. ej. al responder un pedido de info)
create or replace function public.trg_guarda_estado_solicitud()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or public.es_banco() then return new; end if;
  if tg_op = 'INSERT' then
    new.estado := 'pendiente';
  elsif new.estado is distinct from old.estado and new.estado not in ('pendiente', 'en_revision') then
    raise exception 'Sólo el banco puede aprobar, rechazar o pedir información';
  end if;
  return new;
end;
$$;

create trigger guarda_estado_solicitud before insert or update on public.solicitudes
  for each row execute function public.trg_guarda_estado_solicitud();

-- Registrar en el historial cuando el emprendedor responde un pedido de info
create or replace function public.trg_respuesta_info()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if old.estado = 'info_requerida' and new.estado = 'en_revision' then
    perform public.registrar_actividad(auth.uid(), 'respuesta_info', new.id, '{}'::jsonb);
  end if;
  return new;
end;
$$;

create trigger respuesta_info after update on public.solicitudes
  for each row execute function public.trg_respuesta_info();
