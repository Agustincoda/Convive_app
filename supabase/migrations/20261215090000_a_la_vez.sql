-- Dos personas a la vez.
--
-- Estas cuatro funciones primero miran cómo está todo y después escriben. Si otra persona escribía
-- justo en el medio, la segunda decidía con datos viejos: el grupo podía quedar administrado por
-- alguien que ya se había ido, o alguien salir con una parte recién cargada sin pasar.
--
-- «for update» y «for share» bloquean la fila hasta terminar (como synchronized en Java): quien
-- llega segundo espera y mira de nuevo. Lo demás es igual a la migración anterior.

/** Carga un gasto con sus partes, todo junto o nada. */
create or replace function public.cargar_gasto(
  p_grupo uuid,
  p_descripcion text,
  p_categoria text,
  p_monto bigint,
  p_pagado_por uuid,
  p_modo public.modo_reparto,
  p_partes jsonb
) returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  yo uuid := (select auth.uid());
  activos uuid[];
  claves uuid[];
  nuevo uuid;
begin
  if yo is null then
    raise exception 'sin_sesion' using errcode = '42501';
  end if;
  -- Candado compartido: varios pueden cargar a la vez, pero nadie sale del grupo en el medio.
  perform 1 from public.grupos where id = p_grupo for share;
  if not public.es_integrante(p_grupo) then
    raise exception 'no_sos_parte' using errcode = 'P0001';
  end if;

  select array_agg(usuario_id order by usuario_id) into activos
  from public.integrantes where grupo_id = p_grupo and salio_en is null;
  if not p_pagado_por = any (activos) then
    raise exception 'pagador_invalido' using errcode = 'P0001';
  end if;

  -- Las partes: un objeto con exactamente los integrantes de hoy, en centavos enteros, que
  -- sumen el monto. (Un id que no es uuid corta acá con un error de formato.)
  if jsonb_typeof(p_partes) is distinct from 'object' then
    raise exception 'partes_invalidas' using errcode = 'P0001';
  end if;
  select array_agg(clave::uuid order by clave::uuid) into claves
  from jsonb_object_keys(p_partes) as k (clave);
  if claves is distinct from activos then
    raise exception 'partes_invalidas' using errcode = 'P0001';
  end if;
  if exists (
    select 1 from jsonb_each(p_partes) as e (clave, valor)
    where jsonb_typeof(valor) <> 'number' or valor::numeric < 0 or valor::numeric <> trunc(valor::numeric)
  ) then
    raise exception 'partes_invalidas' using errcode = 'P0001';
  end if;
  if (select sum(valor::numeric) from jsonb_each(p_partes) as e (clave, valor)) <> p_monto then
    raise exception 'partes_no_suman' using errcode = 'P0001';
  end if;

  insert into public.gastos (grupo_id, descripcion, categoria, monto_centavos, modo, pagado_por, cargado_por)
  values (p_grupo, p_descripcion, p_categoria, p_monto, p_modo, p_pagado_por, yo)
  returning id into nuevo;

  insert into public.partes (gasto_id, grupo_id, usuario_id, monto_centavos, estado, confirmada_en)
  select
    nuevo,
    p_grupo,
    clave::uuid,
    valor::numeric::bigint,
    case when clave::uuid = p_pagado_por or valor::numeric = 0 then 'confirmada' else 'pendiente' end::public.estado_parte,
    case when clave::uuid = p_pagado_por or valor::numeric = 0 then now() end
  from jsonb_each(p_partes) as e (clave, valor);

  update public.perfiles set tutorial_visto = true where id = yo and not tutorial_visto;
  return nuevo;
end;
$$;

/** «Ya te pagué»: quien tiene una parte pendiente avisa que la transfirió. */
create or replace function public.avisar_pago(p_gasto uuid) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  yo uuid := (select auth.uid());
  actual public.estado_parte;
begin
  select p.estado into actual
  from public.partes p
  where p.gasto_id = p_gasto and p.usuario_id = yo and public.es_integrante(p.grupo_id)
  for update;
  if not found then
    raise exception 'sin_parte' using errcode = 'P0001';
  elsif actual = 'avisada' then
    raise exception 'ya_avisada' using errcode = 'P0001';
  elsif actual = 'confirmada' then
    raise exception 'ya_saldada' using errcode = 'P0001';
  end if;

  update public.partes set estado = 'avisada', avisada_en = now()
  where gasto_id = p_gasto and usuario_id = yo;
end;
$$;

/** Borra un gasto para siempre. Solo quien lo cargó, y solo si nadie avisó ni confirmó un pago. */
create or replace function public.borrar_gasto(p_gasto uuid) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  yo uuid := (select auth.uid());
  gasto public.gastos;
begin
  select * into gasto from public.gastos where id = p_gasto;
  if not found or not public.es_integrante(gasto.grupo_id) then
    raise exception 'no_existe' using errcode = 'P0001';
  end if;
  if gasto.cargado_por <> yo then
    raise exception 'no_lo_cargaste' using errcode = 'P0001';
  end if;
  -- Candado sobre las partes: si alguien está avisando justo ahora, se espera a que termine.
  perform 1 from public.partes where gasto_id = p_gasto for update;
  if exists (
    select 1 from public.partes
    where gasto_id = p_gasto and usuario_id <> gasto.pagado_por and monto_centavos > 0 and estado <> 'pendiente'
  ) then
    raise exception 'tiene_pagos' using errcode = 'P0001';
  end if;
  delete from public.gastos where id = p_gasto;
end;
$$;

/**
 * Salir de un grupo. Solo sin nada pendiente. Si eras anfitrión, pasa a quien está hace más
 * tiempo; si eras la última persona, el grupo se borra.
 */
create or replace function public.salir_de_grupo(p_grupo uuid) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  yo uuid := (select auth.uid());
begin
  -- Candado del grupo: si dos salen a la vez (o alguien carga un gasto), pasan de a uno.
  perform 1 from public.grupos where id = p_grupo for update;
  if not public.es_integrante(p_grupo) then
    raise exception 'no_sos_parte' using errcode = 'P0001';
  end if;
  if exists (
    select 1 from public.partes p
    join public.gastos g on g.id = p.gasto_id
    where g.grupo_id = p_grupo and p.estado <> 'confirmada' and (p.usuario_id = yo or g.pagado_por = yo)
  ) then
    raise exception 'hay_pendientes' using errcode = 'P0001';
  end if;

  update public.integrantes set salio_en = now() where grupo_id = p_grupo and usuario_id = yo;

  if not exists (select 1 from public.integrantes where grupo_id = p_grupo and salio_en is null) then
    delete from public.grupos where id = p_grupo;
  else
    update public.grupos set anfitrion = public.siguiente_anfitrion(p_grupo)
    where id = p_grupo and anfitrion = yo;
  end if;
end;
$$;
