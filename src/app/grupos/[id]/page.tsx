import { Suspense } from "react";
import { Cargando } from "@/components/ui";
import { VistaGrupo } from "./vista";

// El id del grupo sale de la URL: con Cache Components, lo que lo lee va dentro de Suspense.
export default function PaginaGrupo() {
  return (
    <Suspense fallback={<Cargando />}>
      <VistaGrupo />
    </Suspense>
  );
}
