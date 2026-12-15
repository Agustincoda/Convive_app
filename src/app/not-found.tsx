import { BotonLink, Encabezado, Pantalla } from "@/components/ui";

/** Cualquier dirección que no existe. (Los gastos y grupos borrados tienen su propio mensaje.) */
export default function NoEncontrado() {
  return (
    <Pantalla centrada>
      <Encabezado titulo="No encontramos esta página" bajada="Puede que el link esté mal escrito o que ya no exista." />
      <BotonLink href="/inicio">Ir al inicio</BotonLink>
    </Pantalla>
  );
}
