import { Suspense } from "react";
import { Cargando } from "@/components/ui";
import { Tutorial } from "./tutorial";

// Lee ?desde=perfil de la URL: con Cache Components, lo que lo lee va dentro de Suspense.
export default function PaginaTutorial() {
  return (
    <Suspense fallback={<Cargando />}>
      <Tutorial />
    </Suspense>
  );
}
