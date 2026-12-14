import { Suspense } from "react";
import { Cargando } from "@/components/ui";
import { FormularioGasto } from "./formulario";

export default function PaginaNuevoGasto() {
  return (
    <Suspense fallback={<Cargando />}>
      <FormularioGasto />
    </Suspense>
  );
}
