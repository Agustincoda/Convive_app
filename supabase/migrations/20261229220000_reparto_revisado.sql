-- Que un gasto «según ingresos» o en «partes iguales» de verdad lo sea.
--
-- Las partes las calcula el servidor con src/reglas/reparto.ts; la base miraba solo que sumaran el
-- total. Alguien que la llamara directo podía cargar un 0/100 con la etiqueta «según ingresos».
-- La base no vuelve a repartir: solo revisa que lo que llega coincida con la etiqueta.

/** ¿Las partes coinciden con la forma de repartir? A mano vale cualquier división que sume. */
create function public.reparto_coincide(p_modo public.modo_reparto, p_monto bigint, p_partes jsonb) returns boolean
language sql stable security definer set search_path = ''
as $$
  select case p_modo
    when 'manual' then true
    -- El centavo que no se puede dividir le toca a alguien.
    when 'igualitario' then (
      select max(monto::numeric) - min(monto::numeric) <= 1 from jsonb_each_text(p_partes) as e (id, monto)
    )
    -- Hasta un centavo de diferencia por el redondeo. Si a alguien le falta el ingreso, no coincide.
    when 'proporcional' then (
      select count(*) = count(p.ingreso_centavos)
        and coalesce(bool_and(abs(e.monto::numeric - p_monto::numeric * p.ingreso_centavos / total.ingresos) < 2), false)
      from jsonb_each_text(p_partes) as e (id, monto)
      join public.perfiles p on p.id = e.id::uuid
      cross join (
        select sum(ingreso_centavos) as ingresos from public.perfiles
        where id in (select id::uuid from jsonb_object_keys(p_partes) as k (id))
      ) as total
    )
  end;
$$;

revoke execute on function public.reparto_coincide(public.modo_reparto, bigint, jsonb)
from public, anon, authenticated, service_role;

/** Carga un gasto con sus partes, todo junto o nada. Igual que antes, más el control del reparto. */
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
  if not public.reparto_coincide(p_modo, p_monto, p_partes) then
    raise exception 'reparto_no_coincide' using errcode = 'P0001';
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
