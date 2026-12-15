"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Boton, BotonLink, Cargando, Encabezado, MensajeError, Pantalla, Tarjeta } from "@/components/ui";
import { intentar } from "@/components/intentar";
import { useReinicioAlSalir } from "@/components/useReinicioAlSalir";
import { unirseAGrupo } from "@/lib/datos/acciones";
import type { TipoEspacio } from "@/lib/reparto";

interface Datos {
  codigo: string;
  nombre: string;
  tipo: TipoEspacio;
  invita: string | null;
}

/** La invitación abierta: qué grupo es, quién invita y qué ven los demás si te unís. */
export function Aceptar(datos: Datos) {
  const [vuelta, terminar] = useReinicioAlSalir();
  return <Invitacion key={vuelta} {...datos} alUnirse={terminar} />;
}

function Invitacion({ codigo, nombre, tipo, invita, alUnirse }: Datos & { alUnirse: () => void }) {
  const router = useRouter();
  const [error, setError] = useState("");
  const [uniendo, empezar] = useTransition();
  const [listo, setListo] = useState(false);

  if (listo) return <Cargando />;

  function unirme() {
    setError("");
    empezar(async () => {
      const r = await intentar(() => unirseAGrupo(codigo));
      if (!r.ok) return setError(r.error);
      setListo(true);
      alUnirse();
      router.replace(`/grupos/${r.grupoId}`);
    });
  }

  return (
    <Pantalla centrada>
      <Encabezado
        titulo={`Te invitaron a «${nombre}»`}
        bajada={`${invita ?? "Alguien"} te invita a llevar las cuentas ${tipo === "pareja" ? "de la casa, en pareja" : "con el grupo"}.`}
      />
      <Tarjeta>
        <p className="text-sm text-tinta-suave">
          Al unirte vas a ver los gastos del grupo. Los demás van a ver tu nombre, tu alias y, si reparten
          según ingresos, el porcentaje que ponés. Tu ingreso no se muestra, aunque quien conoce el suyo podría
          deducirlo del porcentaje.
        </p>
      </Tarjeta>
      <MensajeError>{error}</MensajeError>
      <div className="flex flex-col gap-3">
        <Boton onClick={unirme} disabled={uniendo}>
          {uniendo ? "Sumándote…" : "Unirme al grupo"}
        </Boton>
        <BotonLink href="/inicio" variante="secundario">
          Ahora no
        </BotonLink>
      </div>
    </Pantalla>
  );
}
