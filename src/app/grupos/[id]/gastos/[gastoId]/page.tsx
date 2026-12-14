import { Suspense } from "react";
import { Cargando } from "@/components/ui";
import { DetalleGasto } from "./detalle";

export default function PaginaDetalleGasto() {
  return (
    <Suspense fallback={<Cargando />}>
      <DetalleGasto />
    </Suspense>
  );
}
