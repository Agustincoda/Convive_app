import { Encabezado, Pantalla } from "@/components/ui";
import { FormularioCodigo } from "./formulario-codigo";

/** Unirse escribiendo el código, para quien no tiene el link a mano. */
export default function Unirse() {
  return (
    <Pantalla>
      <Encabezado
        volverA="/inicio"
        titulo="Sumate a un grupo"
        bajada="Pedile el código a alguien del grupo. Lo encuentra en la pantalla del grupo."
      />
      <FormularioCodigo />
    </Pantalla>
  );
}
