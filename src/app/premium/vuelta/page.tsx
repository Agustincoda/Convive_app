import { Suspense } from "react";
import { Cargando } from "@/front/ui";
import { VueltaDelPago } from "./vista";

/**
 * Adonde vuelve la persona desde Mercado Pago. Lo que diga la dirección (?pago=listo) solo elige el
 * mensaje: esta página no activa nada, espera a que la base diga que ya es Premium.
 */
export default function PaginaVuelta({ searchParams }: PageProps<"/premium/vuelta">) {
  return (
    <Suspense fallback={<Cargando />}>
      <Vuelta searchParams={searchParams} />
    </Suspense>
  );
}

async function Vuelta({ searchParams }: Pick<PageProps<"/premium/vuelta">, "searchParams">) {
  const { pago } = await searchParams;
  return <VueltaDelPago como={pago === "pendiente" || pago === "no" ? pago : "listo"} />;
}
