-- Etapa 1: perfiles.
--
-- El login (Google, sesiones) lo maneja Supabase en su propia tabla, auth.users.
-- Acá guardamos lo que es de Convive: una fila por persona, con el mismo id.

create type public.plan as enum ('gratis', 'premium');
create type public.moneda as enum ('ARS', 'USD');

create table public.perfiles (
  -- Si se borra la cuenta, se borra el perfil.
  id uuid primary key references auth.users (id) on delete cascade,
  nombre text not null
    check (char_length(nombre) between 1 and 40 and nombre = btrim(nombre)),
  -- Centavos enteros. bigint es el long de Java; el tope son los 12 dígitos que acepta la pantalla.
  ingreso_centavos bigint
    check (ingreso_centavos between 1 and 99999999999999),
  -- Dato interno, no se muestra. Solo pesos hasta que haya tipo de cambio para repartir.
  moneda public.moneda not null default 'ARS' check (moneda = 'ARS'),
  alias text not null default '' check (char_length(alias) <= 60),
  plan public.plan not null default 'gratis',
  -- Dato interno del front: para no volver a mostrar el tutorial.
  tutorial_visto boolean not null default false,
  creado_en timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Quién puede qué. Son dos candados y hay que pasar los dos:
--   1) grant: qué operaciones y qué columnas.
--   2) policy (RLS): qué filas.
-- «anon» es alguien sin sesión; «authenticated», alguien que entró.
-- ---------------------------------------------------------------------------

revoke all on public.perfiles from anon, authenticated;

-- Las columnas que no están (plan, moneda, creado_en) no se pueden escribir: ni las propias.
grant select on public.perfiles to authenticated;
grant insert (id, nombre, ingreso_centavos, alias) on public.perfiles to authenticated;
grant update (nombre, ingreso_centavos, alias, tutorial_visto) on public.perfiles to authenticated;

alter table public.perfiles enable row level security;

-- auth.uid() es el id de quien hace la consulta. Sale de su sesión, no lo puede inventar.
create policy "cada uno lee su perfil" on public.perfiles
  for select to authenticated
  using (id = (select auth.uid()));

create policy "cada uno crea su perfil" on public.perfiles
  for insert to authenticated
  with check (id = (select auth.uid()));

create policy "cada uno edita su perfil" on public.perfiles
  for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

-- No hay policy ni grant de borrado: el perfil se va solo con la cuenta.
