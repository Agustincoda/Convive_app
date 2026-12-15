-- Etapa 2: grupos, integrantes e invitaciones.
--
-- Nadie escribe directo en estas tablas. Crear un grupo y unirse pasan por funciones que
-- revisan todo adentro de la base (sesión, perfil, límite del plan, código). Salir de un grupo
-- y borrarlo están en la migración de gastos, porque dependen de lo que quede pendiente.

create type public.tipo_grupo as enum ('pareja', 'grupo');

create table public.grupos (
  id uuid primary key default gen_random_uuid(),
  nombre text not null
    check (char_length(nombre) between 1 and 40 and nombre = btrim(nombre)),
  -- pareja: reparte según ingresos por defecto; grupo: partes iguales.
  tipo public.tipo_grupo not null,
  -- Para invitar: 8 caracteres sin los que se confunden (0/O, 1/I).
  codigo text not null unique check (codigo ~ '^[A-HJ-NP-Z2-9]{8}$'),
  -- Quien lo creó, o a quien le pasó el lugar si se fue. Puede borrar el grupo y cuenta para
  -- el límite del plan gratis. Si borra su cuenta, el grupo sigue y pasa a otra persona.
  anfitrion uuid references public.perfiles (id) on delete set null,
  creado_en timestamptz not null default now()
);
create index on public.grupos (anfitrion);

create table public.integrantes (
  grupo_id uuid not null references public.grupos (id) on delete cascade,
  usuario_id uuid not null references public.perfiles (id) on delete cascade,
  se_unio_en timestamptz not null default now(),
  -- Si salió del grupo. La fila queda para que los gastos viejos sigan mostrando su nombre;
  -- deja de ver el grupo. Si vuelve a unirse, se borra la fecha.
  salio_en timestamptz,
  primary key (grupo_id, usuario_id)
);
create index on public.integrantes (usuario_id);

-- ---------------------------------------------------------------------------
-- Funciones
--
-- «security definer» hace que la función corra con permisos de la base, no de quien la
-- llama (como un método que puede tocar campos privados en Java). Por eso cada una revisa
-- a mano quién llama con auth.uid(), y search_path vacío obliga a nombrar todo con su esquema.
-- ---------------------------------------------------------------------------

/** ¿Quien consulta está hoy en este grupo? La usan las reglas de lectura. */
create function public.es_integrante(p_grupo uuid) returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.integrantes
    where grupo_id = p_grupo and usuario_id = (select auth.uid()) and salio_en is null
  );
$$;

/** Código de invitación al azar. 256 es múltiplo de 32: todas las letras salen igual de seguido. */
create function public.nuevo_codigo() returns text
language plpgsql volatile set search_path = ''
as $$
declare
  letras constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  azar bytea := extensions.gen_random_bytes(8);
  codigo text := '';
begin
  for i in 0..7 loop
    codigo := codigo || substr(letras, get_byte(azar, i) % 32 + 1, 1);
  end loop;
  return codigo;
end;
$$;

/** Lo que escribió la persona, en mayúsculas y sin espacios ni guiones. */
create function public.limpiar_codigo(p_codigo text) returns text
language sql immutable set search_path = ''
as $$
  select upper(regexp_replace(coalesce(p_codigo, ''), '[^A-Za-z0-9]', '', 'g'));
$$;

/** Crea el grupo y suma a quien lo crea, como anfitrión. En el plan gratis, uno solo. */
create function public.crear_grupo(p_nombre text, p_tipo public.tipo_grupo) returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  yo uuid := (select auth.uid());
  mi_plan public.plan;
  nuevo uuid;
begin
  if yo is null then
    raise exception 'sin_sesion' using errcode = '42501';
  end if;

  -- «for update» bloquea el perfil hasta terminar: dos pedidos a la vez no pasan el límite.
  select plan into mi_plan from public.perfiles where id = yo for update;
  if not found then
    raise exception 'sin_perfil' using errcode = 'P0001';
  end if;
  if mi_plan = 'gratis' and exists (select 1 from public.grupos where anfitrion = yo) then
    raise exception 'limite_de_grupos' using errcode = 'P0001';
  end if;

  loop
    begin
      insert into public.grupos (nombre, tipo, codigo, anfitrion)
      values (p_nombre, p_tipo, public.nuevo_codigo(), yo)
      returning id into nuevo;
      exit;
    exception when unique_violation then
      -- Rarísimo: el código ya era de otro grupo. Se prueba con otro.
    end;
  end loop;

  insert into public.integrantes (grupo_id, usuario_id) values (nuevo, yo);
  return nuevo;
end;
$$;

/**
 * Lo que se ve de una invitación antes de aceptarla: nombre y tipo del grupo y su anfitrión.
 * Nada de integrantes ni gastos. Sin fila = el código no existe.
 */
create function public.ver_invitacion(p_codigo text)
returns table (nombre text, tipo public.tipo_grupo, invita text, grupo_id uuid)
language sql stable security definer set search_path = ''
as $$
  select
    g.nombre,
    g.tipo,
    p.nombre,
    -- El id solo para quien ya es parte, así la pantalla lo lleva directo al grupo.
    case when public.es_integrante(g.id) then g.id end
  from public.grupos g
  left join public.perfiles p on p.id = g.anfitrion
  where (select auth.uid()) is not null
    and g.codigo = public.limpiar_codigo(p_codigo);
$$;

/** Se une al grupo de ese código. Si ya estaba, no pasa nada; si se había ido, vuelve. Sin límite. */
create function public.unirse_a_grupo(p_codigo text) returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  yo uuid := (select auth.uid());
  grupo uuid;
begin
  if yo is null then
    raise exception 'sin_sesion' using errcode = '42501';
  end if;
  if not exists (select 1 from public.perfiles where id = yo) then
    raise exception 'sin_perfil' using errcode = 'P0001';
  end if;

  select id into grupo from public.grupos where codigo = public.limpiar_codigo(p_codigo);
  if grupo is null then
    raise exception 'codigo_invalido' using errcode = 'P0001';
  end if;

  insert into public.integrantes (grupo_id, usuario_id) values (grupo, yo)
  on conflict (grupo_id, usuario_id) do update
    set salio_en = null, se_unio_en = now()
    where public.integrantes.salio_en is not null;
  return grupo;
end;
$$;

/**
 * Quiénes están en mis grupos. De los demás se ve nombre, alias, si cargaron el ingreso y
 * el porcentaje que pone cada uno; nunca el monto. El porcentaje se calcula entre los que
 * están hoy y solo aparece si todos cargaron su ingreso. Los que se fueron vienen con
 * activo = false, solo para mostrar su nombre en los gastos viejos.
 */
create function public.integrantes_de_mis_grupos()
returns table (
  grupo_id uuid,
  usuario_id uuid,
  nombre text,
  alias text,
  tiene_ingreso boolean,
  porcentaje double precision,
  activo boolean
)
language sql stable security definer set search_path = ''
as $$
  select
    i.grupo_id,
    p.id,
    p.nombre,
    p.alias,
    p.ingreso_centavos is not null,
    case when i.salio_en is null and bool_and(p.ingreso_centavos is not null) filter (where i.salio_en is null) over grupo
      then (p.ingreso_centavos * 100.0 / sum(p.ingreso_centavos) filter (where i.salio_en is null) over grupo)::double precision
    end,
    i.salio_en is null
  from public.integrantes i
  join public.perfiles p on p.id = i.usuario_id
  where i.grupo_id in (
    select mios.grupo_id from public.integrantes mios
    where mios.usuario_id = (select auth.uid()) and mios.salio_en is null
  )
  window grupo as (partition by i.grupo_id)
  order by i.grupo_id, i.se_unio_en, p.id;
$$;

/** Quien pasa a ser anfitrión si se va el actual: el que está hace más tiempo. */
create function public.siguiente_anfitrion(p_grupo uuid) returns uuid
language sql stable set search_path = ''
as $$
  select usuario_id from public.integrantes
  where grupo_id = p_grupo and salio_en is null
  order by se_unio_en, usuario_id
  limit 1;
$$;

/**
 * Cuando alguien borra su cuenta: si no queda nadie en el grupo, el grupo se borra; si quedan,
 * y se fue el anfitrión, pasa a otra persona.
 */
create function public.al_borrar_integrante() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if not exists (
    select 1 from public.integrantes i where i.grupo_id = old.grupo_id and i.salio_en is null
  ) then
    delete from public.grupos g where g.id = old.grupo_id;
  else
    update public.grupos g
    set anfitrion = public.siguiente_anfitrion(old.grupo_id)
    where g.id = old.grupo_id and (g.anfitrion is null or g.anfitrion = old.usuario_id);
  end if;
  return null;
end;
$$;

create trigger grupo_sin_integrantes
  after delete on public.integrantes
  for each row execute function public.al_borrar_integrante();

-- ---------------------------------------------------------------------------
-- Quién puede qué
-- ---------------------------------------------------------------------------

revoke all on public.grupos, public.integrantes from anon, authenticated;

-- Los grupos se leen directo (solo los propios). Los integrantes, solo con la función de arriba.
grant select on public.grupos to authenticated;
alter table public.grupos enable row level security;
alter table public.integrantes enable row level security;

create policy "los integrantes ven su grupo" on public.grupos
  for select to authenticated
  using (public.es_integrante(id));

-- Supabase deja que cualquiera llame a las funciones nuevas: se lo sacamos y damos permiso
-- solo a quien entró, y solo a las que usa la app.
revoke execute on function
  public.es_integrante(uuid),
  public.nuevo_codigo(),
  public.limpiar_codigo(text),
  public.crear_grupo(text, public.tipo_grupo),
  public.ver_invitacion(text),
  public.unirse_a_grupo(text),
  public.integrantes_de_mis_grupos(),
  public.siguiente_anfitrion(uuid),
  public.al_borrar_integrante()
from public, anon, authenticated;

grant execute on function
  public.es_integrante(uuid),
  public.crear_grupo(text, public.tipo_grupo),
  public.ver_invitacion(text),
  public.unirse_a_grupo(text),
  public.integrantes_de_mis_grupos()
to authenticated;
