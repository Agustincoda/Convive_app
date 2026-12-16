"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { BotonLink, Cargando, Encabezado, Pantalla } from "@/front/ui";
import { useSesion } from "@/front/useSesion";

const CADA_MS = 3_000;
const INTENTOS = 20; // un minuto

export function VueltaDelPago({ como }: { como: "listo" | "pendiente" | "no" }) {
  const sesion = useSesion();
  const router = useRouter();
  const [intentos, setIntentos] = useState(0);
  const esPremium = sesion?.usuario.plan === "premium";
  const esperando = Boolean(sesion) && !esPremium && como === "listo" && intentos < INTENTOS;

  // El aviso de Mercado Pago suele tardar unos segundos: se vuelve a leer la cuenta hasta que llegue.
  useEffect(() => {
    if (!esperando) return;
    const reloj = setTimeout(() => {
      router.refresh();
      setIntentos((n) => n + 1);
    }, CADA_MS);
    return () => clearTimeout(reloj);
  }, [esperando, intentos, router]);

  if (!sesion) return <Cargando />;
  if (esPremium) {
    return (
      <Mensaje titulo="¡Listo! Ya tenés Premium" bajada="Podés crear todos los grupos que quieras y ver el historial completo.">
        <BotonLink href="/inicio">Ir a mis grupos</BotonLink>
      </Mensaje>
    );
  }
  if (como === "no") {
    return (
      <Mensaje titulo="El pago no se hizo" bajada="Si querés, probá de nuevo, con otro medio de pago si hace falta.">
        <BotonLink href="/perfil#premium">Volver a Premium</BotonLink>
      </Mensaje>
    );
  }
  if (esperando) {
    return (
      <Mensaje titulo="Estamos confirmando tu pago" bajada="Suele tardar unos segundos. Podés dejar esta pantalla abierta.">
        <p role="status" className="text-tinta-suave">
          Esperando a Mercado Pago…
        </p>
      </Mensaje>
    );
  }
  return (
    <Mensaje
      titulo="Tu pago está en camino"
      bajada="Cuando Mercado Pago lo confirme, Premium se activa solo. Si elegiste pagar en efectivo, puede tardar hasta que se acredite."
    >
      <BotonLink href="/inicio">Ir a mis grupos</BotonLink>
    </Mensaje>
  );
}

function Mensaje({ titulo, bajada, children }: { titulo: string; bajada: string; children: React.ReactNode }) {
  return (
    <Pantalla centrada>
      <Encabezado titulo={titulo} bajada={bajada} />
      {children}
    </Pantalla>
  );
}
