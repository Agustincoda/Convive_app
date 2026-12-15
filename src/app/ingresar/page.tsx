import { Suspense } from "react";
import { SiHayCuentaIrAInicio } from "@/app/si-hay-cuenta";
import { BotonGoogle } from "@/components/boton-google";
import { Encabezado, Pantalla } from "@/components/ui";

/** Volver a entrar. Si Google falló o la persona canceló, vuelve acá con ?error=google. */
export default function Ingresar({ searchParams }: PageProps<"/ingresar">) {
  return (
    <Pantalla>
      <Suspense fallback={null}>
        <SiHayCuentaIrAInicio />
      </Suspense>
      <Encabezado volverA="/" titulo="Hola de nuevo" bajada="Entrá con la misma cuenta de Google de siempre." />
      <Suspense fallback={<BotonGoogle />}>
        <Entrar searchParams={searchParams} />
      </Suspense>
    </Pantalla>
  );
}

async function Entrar({ searchParams }: Pick<PageProps<"/ingresar">, "searchParams">) {
  const fallo = (await searchParams).error === "google";
  return <BotonGoogle errorInicial={fallo ? "No pudimos entrar con Google. Probá de nuevo." : ""} />;
}
