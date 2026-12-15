import { Suspense } from "react";
import { SiHayCuentaIrAInicio } from "@/app/si-hay-cuenta";
import { BotonGoogle } from "@/components/boton-google";
import { Encabezado, Pantalla } from "@/components/ui";

/** Por qué llegó hasta acá, según ?error=. Cualquier otro valor se ignora. */
const MOTIVOS: Record<string, string> = {
  google: "No pudimos entrar con Google. Probá de nuevo.", // falló o la persona canceló
  sesion: "Se cerró tu sesión. Entrá de nuevo para seguir.", // se venció mientras usaba la app
};

/** Volver a entrar. */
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
  const { error } = await searchParams;
  return <BotonGoogle errorInicial={typeof error === "string" ? (MOTIVOS[error] ?? "") : ""} />;
}
