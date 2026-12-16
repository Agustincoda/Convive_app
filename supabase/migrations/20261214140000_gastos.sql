-- Etapa 3: gastos, partes y pagos; salir de un grupo y borrarlo.
--
-- Un gasto se divide en partes: una por cada integrante, con lo que le toca en centavos.
-- Las partes se calculan en el servidor con src/reglas/reparto.ts y se guardan al cargar el
-- gasto: si después cambia un ingreso, los gastos viejos no se recalculan.
--
-- Como en los grupos, nadie escribe directo: todo pasa por funciones que revisan las reglas.

create type public.modo_reparto as enum ('proporcional', 'igualitario', 'manual');

-- pendiente → avisada («Ya te pagué») → confirmada («Sí, me llegó»).
-- «Todavía no me llegó» vuelve de avisada a pendiente.
create type public.estado_parte as enum ('pendiente', 'avisada', 'confirmada');

create table public.gastos (
  id uuid primary key default gen_random_uuid(),
  grupo_id uuid not null references public.grupos (id) on delete cascade,
  descripcion text not null
    check (char_length(descripcion) between 1 and 60 and descripcion = btrim(descripcion)),
  categoria text not null check (char_length(categoria) between 1 and 30),
  monto_centavos bigint not null check (monto_centavos between 1 and 99999999999999),
  modo public.modo_reparto not null,
  pagado_por uuid not null,
  cargado_por uuid not null,
  fecha timestamptz not null default now(),
  -- Para que las partes puedan exigir que son del mismo grupo que su gasto.
  unique (id, grupo_id),
  -- Quien pagó y quien cargó tienen que ser (o haber sido) del grupo.
  -- Si alguien borra su cuenta, se borran los gastos que pagó o cargó.
  foreign key (grupo_id, pagado_por) references public.integrantes (grupo_id, usuario_id) on delete cascade,
  foreign key (grupo_id, cargado_por) references public.integrantes (grupo_id, usuario_id) on delete cascade
);
create index on public.gastos (grupo_id, fecha desc);

create table public.partes (
  gasto_id uuid not null,
  grupo_id uuid not null,
  usuario_id uuid not null,
  monto_centavos bigint not null check (monto_centavos >= 0),
  estado public.estado_parte not null default 'pendiente',
  avisada_en timestamptz,
  confirmada_en timestamptz,
  primary key (gasto_id, usuario_id),
  foreign key (gasto_id, grupo_id) references public.gastos (id, grupo_id) on delete cascade,
  foreign key (grupo_id, usuario_id) references public.integrantes (grupo_id, usuario_id) on delete cascade,
  check ((estado = 'confirmada') = (confirmada_en is not null)),
  check (estado <> 'avisada' or avisada_en is not null)
);
create index on public.partes (grupo_id);

-- ---------------------------------------------------------------------------
-- Funciones
-- ---------------------------------------------------------------------------

/**
 * Carga un gasto con sus partes, todo junto o nada.
 * p_partes: {"id de cuenta": centavos, ...}, una por cada integrante de hoy, que sumen el monto.
 * La parte de quien pagó (y las de cero) nacen confirmadas: no hay nada que pasar.
 * Con el primer gasto se completa el tutorial.
 */
create function public.cargar_gasto(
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
create function public.avisar_pago(p_gasto uuid) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  yo uuid := (select auth.uid());
  actual public.estado_parte;
begin
  select p.estado into actual
  from public.partes p
  where p.gasto_id = p_gasto and p.usuario_id = yo and public.es_integrante(p.grupo_id);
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

/**
 * Busca la parte de p_de en un gasto que pagó quien llama. Corta si quien llama no pagó ese
 * gasto o si la parte no existe. La usan confirmar y rechazar.
 */
create function public.parte_para_responder(p_gasto uuid, p_de uuid) returns public.estado_parte
language plpgsql stable security definer set search_path = ''
as $$
declare
  yo uuid := (select auth.uid());
  actual public.estado_parte;
begin
  if not exists (
    select 1 from public.gastos g
    where g.id = p_gasto and g.pagado_por = yo and public.es_integrante(g.grupo_id)
  ) then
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
create function public.confirmar_pago(p_gasto uuid, p_de uuid) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if public.parte_para_responder(p_gasto, p_de) = 'confirmada' then
    raise exception 'ya_saldada' using errcode = 'P0001';
  end if;
  update public.partes set estado = 'confirmada', confirmada_en = now()
  where gasto_id = p_gasto and usuario_id = p_de;
end;
$$;

/** «Todavía no me llegó»: la parte avisada vuelve a pendiente. Solo quien pagó el gasto. */
create function public.rechazar_pago(p_gasto uuid, p_de uuid) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if public.parte_para_responder(p_gasto, p_de) <> 'avisada' then
    raise exception 'sin_aviso' using errcode = 'P0001';
  end if;
  update public.partes set estado = 'pendiente', avisada_en = null
  where gasto_id = p_gasto and usuario_id = p_de;
end;
$$;

/**
 * Borra un gasto para siempre (no queda en el historial). Solo quien lo cargó, y solo si
 * nadie avisó ni confirmó un pago de ese gasto.
 */
create function public.borrar_gasto(p_gasto uuid) returns void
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
 * Salir de un grupo. Solo sin nada pendiente: ni partes que te tienen que pasar ni partes que
 * tenés que pasar. Si eras anfitrión, pasa a quien está hace más tiempo; si eras la última
 * persona, el grupo se borra.
 */
create function public.salir_de_grupo(p_grupo uuid) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  yo uuid := (select auth.uid());
begin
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

/** Borra el grupo con todos sus gastos, para todos y para siempre. Solo el anfitrión. */
create function public.borrar_grupo(p_grupo uuid) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if not public.es_integrante(p_grupo) then
    raise exception 'no_sos_parte' using errcode = 'P0001';
  end if;
  if not exists (select 1 from public.grupos where id = p_grupo and anfitrion = (select auth.uid())) then
    raise exception 'no_sos_anfitrion' using errcode = 'P0001';
  end if;
  delete from public.grupos where id = p_grupo;
end;
$$;

-- ---------------------------------------------------------------------------
-- Quién puede qué
-- ---------------------------------------------------------------------------

revoke all on public.gastos, public.partes from anon, authenticated;

-- Los de hoy ven todos los gastos del grupo, también los de antes de que se unieran.
grant select on public.gastos, public.partes to authenticated;
alter table public.gastos enable row level security;
alter table public.partes enable row level security;

create policy "los integrantes ven los gastos del grupo" on public.gastos
  for select to authenticated
  using (public.es_integrante(grupo_id));

create policy "los integrantes ven las partes del grupo" on public.partes
  for select to authenticated
  using (public.es_integrante(grupo_id));

revoke execute on function
  public.cargar_gasto(uuid, text, text, bigint, uuid, public.modo_reparto, jsonb),
  public.avisar_pago(uuid),
  public.parte_para_responder(uuid, uuid),
  public.confirmar_pago(uuid, uuid),
  public.rechazar_pago(uuid, uuid),
  public.borrar_gasto(uuid),
  public.salir_de_grupo(uuid),
  public.borrar_grupo(uuid)
from public, anon, authenticated;

grant execute on function
  public.cargar_gasto(uuid, text, text, bigint, uuid, public.modo_reparto, jsonb),
  public.avisar_pago(uuid),
  public.confirmar_pago(uuid, uuid),
  public.rechazar_pago(uuid, uuid),
  public.borrar_gasto(uuid),
  public.salir_de_grupo(uuid),
  public.borrar_grupo(uuid)
to authenticated;
