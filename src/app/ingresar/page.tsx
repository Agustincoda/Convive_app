"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { ElegirIngreso } from "@/components/elegir-ingreso";
import { BotonLink, Cargando, Encabezado, Pantalla, textoDeError } from "@/components/ui";
import { aplicar, useEstado } from "@/lib/datos/almacen";
import { haySesion, iniciarSesion, type DatosIngreso } from "@/lib/datos/modelo";

/** Volver a entrar a la cuenta de este dispositivo (simulado hasta que haya back). */
export default function Ingresar() {
  const estado = useEstado();
  const router = useRouter();
  const [error, setError] = useState("");

  const conSesion = estado !== null && haySesion(estado);
  useEffect(() => {
    if (conSesion) router.replace("/inicio");
  }, [conSesion, router]);

  if (!estado || conSesion) return <Cargando />;

  if (!estado.usuario) {
    return (
      <Pantalla centrada>
        <Encabezado
          volverA="/"
          titulo="No hay una cuenta en este dispositivo"
          bajada="Por ahora la cuenta queda guardada en el dispositivo donde la creaste. Cuando esté lista la versión con servidor, vas a poder entrar desde cualquier lado."
        />
        <BotonLink href="/empezar">Crear mi cuenta</BotonLink>
      </Pantalla>
    );
  }

  function entrar(datos: DatosIngreso) {
    try {
      aplicar((s) => iniciarSesion(s, datos));
      router.replace("/inicio");
    } catch (err) {
      setError(textoDeError(err));
    }
  }

  return (
    <Pantalla>
      <Encabezado
        volverA="/"
        titulo={`Hola de nuevo, ${estado.usuario.nombre}`}
        bajada={estado.usuario.ingresoCon === "google" ? "Tu cuenta es con Google." : "Tu cuenta es con mail."}
      />
      <ElegirIngreso alElegir={entrar} error={error} alCambiarForma={() => setError("")} />
    </Pantalla>
  );
}
