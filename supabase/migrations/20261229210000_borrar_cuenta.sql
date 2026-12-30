-- Borrar la cuenta sin tocar las cuentas de los demás.
--
-- Antes, al borrar una cuenta se iban con ella los gastos que esa persona había pagado o cargado y
-- sus partes en los otros: a los demás les cambiaba el saldo. Ahora el perfil se vacía en vez de
-- borrarse, y en los gastos viejos queda «Cuenta borrada» en lugar del nombre.

alter table public.perfiles
  -- Con «on delete cascade», al irse la cuenta se iba el perfil y todo lo que colgaba de él.
  drop constraint perfiles_id_fkey,
  add column borrado_en timestamptz;

-- La sesión de otro celular puede seguir abierta un rato: ya no lee ni edita ese perfil.
drop policy "cada uno lee su perfil" on public.perfiles;
create policy "cada uno lee su perfil" on public.perfiles
  for select to authenticated
  using (id = (select auth.uid()) and borrado_en is null);

drop policy "cada uno edita su perfil" on public.perfiles;
create policy "cada uno edita su perfil" on public.perfiles
  for update to authenticated
  using (id = (select auth.uid()) and borrado_en is null)
  with check (id = (select auth.uid()));

/** Tampoco crea grupos ni se une a uno. «for share» espera si la cuenta se está borrando justo ahora. */
create function public.al_entrar_a_un_grupo() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  borrado timestamptz;
begin
  if new.salio_en is null then
    select borrado_en into borrado from public.perfiles where id = new.usuario_id for share;
    if borrado is not null then
      raise exception 'sin_perfil' using errcode = 'P0001';
    end if;
  end if;
  return new;
end;
$$;

create trigger entra_con_cuenta
  before insert or update on public.integrantes
  for each row execute function public.al_entrar_a_un_grupo();

/**
 * Corre siempre que se borra una cuenta, desde la app o desde el panel de Supabase:
 *   1. Lo que le tenían que pasar queda saldado: ya no hay quien lo confirme.
 *   2. Sale de sus grupos. Si administraba uno, pasa a quien está hace más tiempo; si no queda
 *      nadie, el grupo se borra.
 *   3. Se vacía su perfil. Si no compartió ningún gasto con nadie, se borra entero.
 */
create function public.al_borrar_cuenta() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  grupo uuid;
begin
  -- Primero los grupos y después el perfil, como las demás funciones: así no se traban entre ellas.
  perform 1 from public.grupos g
  where g.id in (select i.grupo_id from public.integrantes i where i.usuario_id = old.id and i.salio_en is null)
  order by g.id for update;
  perform 1 from public.perfiles where id = old.id for update;

  update public.partes p set estado = 'confirmada', confirmada_en = now()
  from public.gastos g
  where g.id = p.gasto_id and g.pagado_por = old.id and p.estado <> 'confirmada';

  for grupo in
    select i.grupo_id from public.integrantes i where i.usuario_id = old.id and i.salio_en is null
  loop
    perform 1 from public.grupos where id = grupo for update;
    update public.integrantes set salio_en = now() where grupo_id = grupo and usuario_id = old.id;
    if not exists (select 1 from public.integrantes where grupo_id = grupo and salio_en is null) then
      delete from public.grupos where id = grupo;
    else
      update public.grupos set anfitrion = public.siguiente_anfitrion(grupo)
      where id = grupo and anfitrion = old.id;
    end if;
  end loop;

  -- Las compras quedan sin nombre: hay que conservarlas por la contabilidad.
  update public.compras set usuario_id = null where usuario_id = old.id;

  update public.perfiles
  set nombre = 'Cuenta borrada', ingreso_centavos = null, alias = '', plan = 'gratis', borrado_en = now()
  where id = old.id;
  -- Donde no compartió ningún gasto, no hace falta que quede ni eso.
  delete from public.integrantes i
  where i.usuario_id = old.id
    and not exists (select 1 from public.partes p where p.grupo_id = i.grupo_id and p.usuario_id = old.id)
    and not exists (
      select 1 from public.gastos g where g.grupo_id = i.grupo_id and old.id in (g.pagado_por, g.cargado_por)
    );
  delete from public.perfiles p
  where p.id = old.id and not exists (select 1 from public.integrantes i where i.usuario_id = p.id);
  return old;
end;
$$;

create trigger al_borrar_cuenta
  before delete on auth.users
  for each row execute function public.al_borrar_cuenta();

/** Al borrarse un grupo, los perfiles vacíos que solo seguían ahí por ese grupo también se van. */
create or replace function public.al_borrar_integrante() returns trigger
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
  delete from public.perfiles p
  where p.id = old.usuario_id and p.borrado_en is not null
    and not exists (select 1 from public.integrantes i where i.usuario_id = p.id);
  return null;
end;
$$;

/**
 * «Borrar mi cuenta». No se puede si te falta pasarle plata a alguien. Lo que ya avisaste («Ya te
 * pagué») no frena: tu parte está hecha, y quien pagó lo puede confirmar aunque te hayas ido.
 */
create function public.borrar_mi_cuenta() returns void
language plpgsql security definer set search_path = ''
as $$
declare
  yo uuid := (select auth.uid());
begin
  if yo is null then
    raise exception 'sin_sesion' using errcode = '42501';
  end if;
  -- Candado de sus grupos: nadie le carga un gasto entre que se revisa y se borra.
  perform 1 from public.grupos g
  where g.id in (select i.grupo_id from public.integrantes i where i.usuario_id = yo and i.salio_en is null)
  order by g.id for update;
  if exists (select 1 from public.partes where usuario_id = yo and estado = 'pendiente') then
    raise exception 'te_falta_pasar' using errcode = 'P0001';
  end if;
  delete from auth.users where id = yo; -- lo demás lo hace al_borrar_cuenta
end;
$$;

revoke execute on function
  public.al_entrar_a_un_grupo(),
  public.al_borrar_cuenta(),
  public.borrar_mi_cuenta()
from public, anon, authenticated, service_role;
grant execute on function public.borrar_mi_cuenta() to authenticated;
