-- El historial del plan gratis lo recorta la base.
--
-- Con el plan gratis se ven los últimos 10 gastos saldados de cada grupo. Hasta ahora la base los
-- mandaba todos y recortaba el servidor de Convive. Ahora los que no se ven no salen de la base:
-- la lectura es más chica y no hay forma de saltearlo. No se borra nada: con Premium aparecen.
-- El 10 es el mismo que SALDADOS_A_MOSTRAR en src/reglas/modelo.ts.

/**
 * Los gastos saldados que quien consulta no ve por su plan. Vacío con Premium. Un gasto está
 * saldado si todas sus partes están confirmadas, y se saldó con la última confirmación.
 */
create function public.gastos_ocultos() returns table (gasto_id uuid, grupo_id uuid)
language sql stable security definer set search_path = ''
as $$
  select s.id, s.grupo_id
  from (
    select g.id, g.grupo_id,
      row_number() over (partition by g.grupo_id order by greatest(g.fecha, max(p.confirmada_en)) desc, g.id) as puesto
    from public.gastos g
    join public.partes p on p.gasto_id = g.id
    where g.grupo_id in (
        select i.grupo_id from public.integrantes i
        where i.usuario_id = (select auth.uid()) and i.salio_en is null
      )
      and exists (select 1 from public.perfiles where id = (select auth.uid()) and plan = 'gratis')
    group by g.id
    having bool_and(p.estado = 'confirmada')
  ) as s
  where s.puesto > 10;
$$;

/** Cuántos no se ven en cada grupo, para contarlo en la pantalla. */
create function public.saldados_ocultos() returns table (grupo_id uuid, cantidad bigint)
language sql stable security definer set search_path = ''
as $$
  select o.grupo_id, count(*) from public.gastos_ocultos() o group by o.grupo_id;
$$;

revoke execute on function public.gastos_ocultos(), public.saldados_ocultos()
from public, anon, authenticated, service_role;
grant execute on function public.gastos_ocultos(), public.saldados_ocultos() to authenticated;

-- El «not in» se calcula una vez por consulta, no una por fila.
drop policy "los integrantes ven los gastos del grupo" on public.gastos;
create policy "los integrantes ven los gastos del grupo" on public.gastos
  for select to authenticated
  using (public.es_integrante(grupo_id) and id not in (select o.gasto_id from public.gastos_ocultos() o));

drop policy "los integrantes ven las partes del grupo" on public.partes;
create policy "los integrantes ven las partes del grupo" on public.partes
  for select to authenticated
  using (public.es_integrante(grupo_id) and gasto_id not in (select o.gasto_id from public.gastos_ocultos() o));
