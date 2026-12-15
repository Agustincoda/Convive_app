"use client";

import { useRouter } from "next/navigation";
import { startTransition, useEffect } from "react";
import { Boton, Encabezado, Pantalla } from "@/components/ui";

/**
 * Lo que se ve si el servidor no pudo leer los datos (por ejemplo, la base no responde).
 * En producción el detalle del error queda solo en el registro del servidor.
 */
export default function PantallaDeError({ error, retry }: { error: unknown; retry: () => void }) {
  const router = useRouter();
  useEffect(() => {
    console.error(error);
  }, [error]);

  function reintentar() {
    startTransition(() => {
      router.refresh(); // vuelve a leer la sesión, que está en el layout
      retry(); // y vuelve a dibujar la pantalla que falló
    });
  }

  return (
    <Pantalla centrada>
      <Encabezado titulo="No pudimos cargar tus datos" bajada="Probá de nuevo en un rato." />
      <Boton onClick={reintentar}>Probar de nuevo</Boton>
    </Pantalla>
  );
}
