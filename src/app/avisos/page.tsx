"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { BarraSuperior } from "@/components/barra";
import { useSesion } from "@/components/useSesion";
import { Boton, Cargando, Encabezado, MensajeError, Pantalla, textoDeError } from "@/components/ui";
import { aplicar } from "@/lib/datos/almacen";
import {
  confirmarPago,
  estadoDeParte,
  integrantesDe,
  marcarAvisosLeidos,
  misAvisos,
  rechazarPago,
  type Aviso,
  type Estado,
} from "@/lib/datos/modelo";
import { formatearPesos } from "@/lib/reparto";

/**
 * Avisos (la campanita). Hoy se ven dentro de la app; cuando haya back, estos mismos
 * avisos llegan como notificación al celular.
 */
export default function Avisos() {
  const sesion = useSesion();
  const [error, setError] = useState("");
  const hayEstado = Boolean(sesion);

  // Al abrir la pantalla, los avisos informativos se marcan como leídos.
  // Los que esperan que confirmes un pago quedan sin leer hasta que respondas.
  useEffect(() => {
    if (hayEstado) aplicar((s) => marcarAvisosLeidos(s));
  }, [hayEstado]);

  if (!sesion) return <Cargando />;
  const avisos = misAvisos(sesion.estado);

  return (
    <Pantalla>
      <BarraSuperior volverA="/inicio" textoVolver="Mis grupos" />
      <Encabezado titulo="Avisos" />
      <MensajeError>{error}</MensajeError>
      {avisos.length === 0 ? (
        <p className="text-tinta-suave">
          No tenés avisos. Cuando alguien te pague su parte de un gasto, te avisamos acá.
        </p>
      ) : (
        <ul className="flex flex-col gap-3">
          {avisos.map((a) => (
            <ItemAviso key={a.id} estado={sesion.estado} aviso={a} alError={setError} />
          ))}
        </ul>
      )}
    </Pantalla>
  );
}

function ItemAviso({
  estado,
  aviso,
  alError,
}: {
  estado: Estado;
  aviso: Aviso;
  alError: (e: string) => void;
}) {
  const grupo = estado.grupos.find((g) => g.id === aviso.grupoId);
  const gasto = estado.gastos.find((g) => g.id === aviso.gastoId);
  if (!grupo || !gasto) return null;

  const quien = integrantesDe(estado, grupo).find((i) => i.id === aviso.de)?.nombre ?? "Alguien";
  const monto = formatearPesos(aviso.montoCentavos);
  const cuando = new Intl.DateTimeFormat("es-AR", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(aviso.creadoEn));

  const esperaRespuesta =
    aviso.tipo === "pago_avisado" && estadoDeParte(estado, aviso.gastoId, aviso.de) === "avisado";

  let texto: string;
  switch (aviso.tipo) {
    case "pago_avisado":
      texto = `${quien} avisó que te pagó su parte de «${gasto.descripcion}»: ${monto}.`;
      break;
    case "pago_confirmado":
      texto = `${quien} confirmó que le llegó tu parte de «${gasto.descripcion}»: ${monto}.`;
      break;
    case "pago_rechazado":
      texto = `A ${quien} todavía no le llegó tu parte de «${gasto.descripcion}» (${monto}). Fijate si la transferencia salió.`;
      break;
  }

  function responder(llego: boolean) {
    try {
      aplicar((s, ent) =>
        llego
          ? confirmarPago(s, aviso.gastoId, aviso.de, aviso.para, ent)
          : rechazarPago(s, aviso.gastoId, aviso.de, aviso.para, ent),
      );
      alError("");
    } catch (e) {
      alError(textoDeError(e));
    }
  }

  return (
    <li
      className={`flex flex-col gap-3 rounded-3xl border p-4 ${
        aviso.leido ? "border-borde bg-superficie" : "border-frambuesa bg-superficie"
      }`}
    >
      <div className="flex gap-3">
        {!aviso.leido && (
          <span aria-label="Sin leer" className="mt-2 h-2.5 w-2.5 shrink-0 rounded-full bg-frambuesa" />
        )}
        <div className="flex flex-col gap-1">
          <p className="font-semibold">{texto}</p>
          <p className="text-sm text-tinta-suave">
            {grupo.nombre} · {cuando} ·{" "}
            <Link href={`/grupos/${grupo.id}/gastos/${gasto.id}`} className="font-semibold text-frambuesa">
              Ver gasto
            </Link>
          </p>
        </div>
      </div>
      {esperaRespuesta && (
        <div className="flex gap-2">
          <Boton className="flex-1 py-3!" onClick={() => responder(true)}>
            Sí, me llegó
          </Boton>
          <Boton variante="secundario" className="py-3!" onClick={() => responder(false)}>
            Todavía no
          </Boton>
        </div>
      )}
    </li>
  );
}
