-- El plan gratis deja crear un grupo. Hasta ahora se contaban los que administrabas: si el
-- anfitrión se iba y te pasaba el lugar, ya no podías crear el tuyo.
--
-- Ahora se guarda quién creó cada grupo y cuentan solo los que creaste y seguís administrando.
-- Si dejás tu grupo, se libera el lugar (igual que antes).

alter table public.grupos
  -- Quien lo creó. No cambia aunque lo administre otra persona. Vacío si borró su cuenta.
  add column creado_por uuid references public.perfiles (id) on delete set null;

-- En los grupos de antes: quien lo creó se sumó en el mismo instante en que se creó el grupo.
update public.grupos g
set creado_por = i.usuario_id
from public.integrantes i
where i.grupo_id = g.id and i.se_unio_en = g.creado_en;

/** Crea el grupo y suma a quien lo crea, como anfitrión. En el plan gratis, uno solo. */
create or replace function public.crear_grupo(p_nombre text, p_tipo public.tipo_grupo) returns uuid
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
  -- Los que heredaste (los creó otra persona) no cuentan.
  if mi_plan = 'gratis' and exists (
    select 1 from public.grupos where anfitrion = yo and creado_por = yo
  ) then
    raise exception 'limite_de_grupos' using errcode = 'P0001';
  end if;

  loop
    begin
      insert into public.grupos (nombre, tipo, codigo, anfitrion, creado_por)
      values (p_nombre, p_tipo, public.nuevo_codigo(), yo, yo)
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
