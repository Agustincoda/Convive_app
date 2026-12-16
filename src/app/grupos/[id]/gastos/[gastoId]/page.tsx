import { Suspense } from "react";
import { Cargando } from "@/front/ui";
import { DetalleGasto } from "./detalle";

export default function PaginaDetalleGasto() {
  return (
    <Suspense fallback={<Cargando />}>
      <DetalleGasto />
    </Suspense>
  );
}
