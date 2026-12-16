-- Etapa 5: compras de Premium y pedidos de arrepentimiento.
--
-- Regla: Premium se activa solo cuando Mercado Pago le confirma el pago al servidor. Por eso
-- ninguna de estas funciones se puede llamar con la sesión de una persona, ni siquiera para
-- empezar una compra: si no, alguien podría anotarse una de un centavo. Las usa únicamente el
-- servidor de Convive, con su clave secreta («service_role»). Esa clave no puede tocar las tablas
-- directo: solo estas cuatro funciones.

-- pendiente → aprobada → devuelta.
-- «repetida»: pagó dos veces la misma compra (dos pestañas). Queda anotada para devolverle.
create type public.estado_compra as enum ('pendiente', 'aprobada', 'repetida', 'devuelta');

create table public.compras (
  id uuid primary key default gen_random_uuid(),
  -- Si borra la cuenta, la compra queda sin nombre: hay que conservarla por la contabilidad.
  usuario_id uuid references public.perfiles (id) on delete set null,
  -- El precio de ese momento, en centavos. Si después cambia, las compras viejas no.
  monto_centavos bigint not null check (monto_centavos between 1 and 99999999999999),
  estado public.estado_compra not null default 'pendiente',
  -- Número de pago en Mercado Pago. Único: un mismo pago nunca cuenta dos veces.
  pago_id text unique check (pago_id ~ '^[0-9]{1,30}$'),
  creada_en timestamptz not null default now(),
  aprobada_en timestamptz,
  devuelta_en timestamptz,
  check ((estado = 'pendiente') = (pago_id is null))
);
create index on public.compras (usuario_id);

create table public.arrepentimientos (
  codigo text primary key,
  mail text not null check (char_length(mail) <= 254 and mail ~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'),
  -- Lo que haya puesto para encontrar el pago. No es obligatorio.
  pago_id text check (pago_id ~ '^[0-9]{1,30}$'),
  pedido_en timestamptz not null default now(),
  -- Se completa a mano cuando se hizo la devolución.
  atendido_en timestamptz
);
-- Un solo pedido abierto por mail.
create unique index on public.arrepentimientos (mail) where atendido_en is null;

-- ---------------------------------------------------------------------------
-- Funciones
-- ---------------------------------------------------------------------------

/** Anota que alguien va a pagar. Si ya tenía una sin pagar de hoy y al mismo precio, usa esa. */
create function public.crear_compra(p_usuario uuid, p_monto bigint) returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  mi_plan public.plan;
  compra uuid;
begin
  -- Candado sobre el perfil: dos toques seguidos no anotan dos compras.
  select plan into mi_plan from public.perfiles where id = p_usuario for update;
  if not found then
    raise exception 'sin_perfil' using errcode = 'P0001';
  end if;
  if mi_plan = 'premium' then
    raise exception 'ya_premium' using errcode = 'P0001';
  end if;

  select id into compra from public.compras
  where usuario_id = p_usuario and estado = 'pendiente' and monto_centavos = p_monto
    and creada_en > now() - interval '1 day'
  order by creada_en desc limit 1;
  if compra is null then
    insert into public.compras (usuario_id, monto_centavos) values (p_usuario, p_monto) returning id into compra;
  end if;
  return compra;
end;
$$;

/**
 * Mercado Pago dijo que el pago está aprobado: activa Premium. Se puede llamar varias veces con el
 * mismo pago (Mercado Pago repite los avisos) y solo cuenta la primera. Devuelve qué pasó.
 */
create function public.aprobar_compra(p_compra uuid, p_pago text, p_monto bigint) returns text
language plpgsql security definer set search_path = ''
as $$
declare
  compra public.compras;
begin
  select * into compra from public.compras where id = p_compra for update;
  if not found then
    return 'no_existe';
  end if;
  if exists (select 1 from public.compras where pago_id = p_pago) then
    return 'ya_estaba';
  end if;
  if compra.monto_centavos <> p_monto then
    return 'monto_distinto';
  end if;

  if compra.estado = 'pendiente' then
    update public.compras set estado = 'aprobada', pago_id = p_pago, aprobada_en = now() where id = p_compra;
  elsif compra.estado = 'devuelta' then
    -- Se arrepintió y volvió a pagar con el mismo link: es una compra nueva.
    insert into public.compras (usuario_id, monto_centavos, estado, pago_id, aprobada_en)
    values (compra.usuario_id, p_monto, 'aprobada', p_pago, now());
  else
    insert into public.compras (usuario_id, monto_centavos, estado, pago_id, aprobada_en)
    values (compra.usuario_id, p_monto, 'repetida', p_pago, now());
    return 'repetida';
  end if;

  update public.perfiles set plan = 'premium' where id = compra.usuario_id;
  return 'activada';
end;
$$;

/** Se devolvió la plata (arrepentimiento o desconocimiento): vuelve al plan gratis. No borra nada. */
create function public.devolver_compra(p_pago text) returns text
language plpgsql security definer set search_path = ''
as $$
declare
  compra public.compras;
begin
  select * into compra from public.compras where pago_id = p_pago for update;
  if not found then
    return 'no_existe';
  end if;
  if compra.estado = 'devuelta' then
    return 'ya_estaba';
  end if;
  update public.compras set estado = 'devuelta', devuelta_en = now() where id = compra.id;

  -- Si pagó dos veces y se le devolvió una, la otra lo mantiene en Premium.
  update public.compras set estado = 'aprobada'
  where id = (
    select id from public.compras
    where usuario_id = compra.usuario_id and estado = 'repetida' and compra.estado = 'aprobada'
    order by aprobada_en limit 1
  );
  if not exists (select 1 from public.compras where usuario_id = compra.usuario_id and estado = 'aprobada') then
    update public.perfiles set plan = 'gratis' where id = compra.usuario_id;
  end if;
  return 'devuelta';
end;
$$;

/**
 * Botón de arrepentimiento: anota el pedido y devuelve su código. Si ese mail ya tenía uno
 * abierto, devuelve el mismo. Es público (la ley no deja pedir una cuenta): tiene un tope por hora.
 */
create function public.pedir_arrepentimiento(p_mail text, p_pago text default null) returns text
language plpgsql security definer set search_path = ''
as $$
declare
  abierto text;
begin
  select codigo into abierto from public.arrepentimientos where mail = lower(p_mail) and atendido_en is null;
  if found then
    return abierto;
  end if;
  if (select count(*) from public.arrepentimientos where pedido_en > now() - interval '1 hour') >= 100 then
    raise exception 'muchos_pedidos' using errcode = 'P0001';
  end if;
  insert into public.arrepentimientos (codigo, mail, pago_id)
  values ('ARR-' || public.nuevo_codigo(), lower(p_mail), p_pago)
  -- Dos toques a la vez: el segundo espera y se queda con el código del primero.
  on conflict (mail) where atendido_en is null do update set mail = excluded.mail
  returning codigo into abierto;
  return abierto;
end;
$$;

-- ---------------------------------------------------------------------------
-- Quién puede qué
-- ---------------------------------------------------------------------------

revoke all on public.compras, public.arrepentimientos from anon, authenticated, service_role;
-- Supabase le deja por defecto algunos permisos sobre las tablas de antes (vaciarlas, por ejemplo).
revoke all on public.perfiles, public.grupos, public.integrantes, public.gastos, public.partes from service_role;
alter table public.compras enable row level security;
alter table public.arrepentimientos enable row level security;

-- Cada uno puede leer sus compras. Nadie las escribe. Los arrepentimientos no los lee nadie.
grant select on public.compras to authenticated;
create policy "cada uno lee sus compras" on public.compras
  for select to authenticated
  using (usuario_id = (select auth.uid()));

revoke execute on function
  public.crear_compra(uuid, bigint),
  public.aprobar_compra(uuid, text, bigint),
  public.devolver_compra(text),
  public.pedir_arrepentimiento(text, text)
from public, anon, authenticated;

grant execute on function
  public.crear_compra(uuid, bigint),
  public.aprobar_compra(uuid, text, bigint),
  public.devolver_compra(text),
  public.pedir_arrepentimiento(text, text)
to service_role;
