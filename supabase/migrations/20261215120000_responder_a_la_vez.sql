-- Confirmar un pago justo cuando otra persona borra ese gasto.
--
-- El «update» esperaba a que terminara el borrado, no encontraba la fila y no avisaba: la app
-- decía que salió bien. Ahora, si no cambió ninguna fila («not found»), se informa.

/** Revisa que quien llama pagó el gasto y devuelve en qué estado está la parte de `p_de`. */
create or replace function public.parte_para_responder(p_gasto uuid, p_de uuid) returns public.estado_parte
language plpgsql stable security definer set search_path = ''
as $$
declare
  yo uuid := (select auth.uid());
  gasto public.gastos;
  actual public.estado_parte;
begin
  select * into gasto from public.gastos where id = p_gasto;
  -- A quien no es del grupo se le responde lo mismo que si no existiera.
  if not found or not public.es_integrante(gasto.grupo_id) then
    raise exception 'no_existe' using errcode = 'P0001';
  end if;
  if gasto.pagado_por <> yo then
    raise exception 'no_pagaste_este_gasto' using errcode = 'P0001';
  end if;
  select estado into actual from public.partes where gasto_id = p_gasto and usuario_id = p_de and usuario_id <> yo;
  if not found then
    raise exception 'sin_parte' using errcode = 'P0001';
  end if;
  return actual;
end;
$$;

/** «Sí, me llegó» (o «Ya me pagó», sin aviso previo): solo quien pagó el gasto. */
create or replace function public.confirmar_pago(p_gasto uuid, p_de uuid) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if public.parte_para_responder(p_gasto, p_de) = 'confirmada' then
    raise exception 'ya_saldada' using errcode = 'P0001';
  end if;
  update public.partes set estado = 'confirmada', confirmada_en = now()
  where gasto_id = p_gasto and usuario_id = p_de;
  if not found then
    raise exception 'no_existe' using errcode = 'P0001';
  end if;
end;
$$;

/** «Todavía no me llegó»: la parte avisada vuelve a pendiente. Solo quien pagó el gasto. */
create or replace function public.rechazar_pago(p_gasto uuid, p_de uuid) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if public.parte_para_responder(p_gasto, p_de) <> 'avisada' then
    raise exception 'sin_aviso' using errcode = 'P0001';
  end if;
  -- Se vuelve a pedir que siga avisada: pudo confirmarla desde otro celular en el medio.
  update public.partes set estado = 'pendiente', avisada_en = null
  where gasto_id = p_gasto and usuario_id = p_de and estado = 'avisada';
  if not found then
    raise exception 'sin_aviso' using errcode = 'P0001';
  end if;
end;
$$;
