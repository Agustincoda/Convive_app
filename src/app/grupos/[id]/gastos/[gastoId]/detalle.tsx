"use client";

import { useParams, useRouter } from "next/navigation";
import { useLayoutEffect, useState, useTransition } from "react";
import { BarraSuperior } from "@/front/barra";
import { Confirmar, type Pregunta } from "@/front/confirmar";
import { intentar } from "@/front/intentar";
import { useSesion } from "@/front/useSesion";
import {
  Boton,
  BotonLink,
  Cargando,
  Encabezado,
  MensajeError,
  MontoGrande,
  Pantalla,
  Tarjeta,
} from "@/front/ui";
import { type Resultado } from "@/back/acciones/comun";
import { avisarPago, borrarGasto, confirmarPago, rechazarPago } from "@/back/acciones/gastos";
import {
  TEXTO_REPARTO,
  estadoDeParte,
  miIdEn,
  nombreEn,
  partesAPasar,
  puedoBorrarGasto,
  type Estado,
  type EstadoParte,
  type GastoGuardado,
  type Grupo,
  type Integrante,
} from "@/reglas/modelo";
import { formatearPesos } from "@/reglas/reparto";

export function DetalleGasto() {
  const { id, gastoId } = useParams<{ id: string; gastoId: string }>();
  const sesion = useSesion();
  if (!sesion) return <Cargando />;

  const { estado } = sesion;
  const grupo = estado.grupos.find((g) => g.id === id);
  const gasto = estado.gastos.find((g) => g.id === gastoId && g.grupoId === id);
  const yo = grupo ? miIdEn(estado, grupo) : null;

  if (!grupo || !gasto || !yo) {
    return (
      <Pantalla centrada>
        <Encabezado titulo="No encontramos este gasto" bajada="Puede que se haya borrado." />
        <BotonLink href={grupo ? `/grupos/${grupo.id}` : "/inicio"}>Volver</BotonLink>
      </Pantalla>
    );
  }

  return <Detalle estado={estado} gasto={gasto} grupo={grupo} yo={yo} />;
}

function Detalle({ estado, gasto, grupo, yo }: { estado: Estado; gasto: GastoGuardado; grupo: Grupo; yo: string }) {
  const router = useRouter();
  const [error, setError] = useState("");
  // Next recuerda la pantalla al salir: el mensaje no tiene que estar ahí si vuelve.
  useLayoutEffect(() => () => setError(""), []);
  const [pregunta, setPregunta] = useState<Pregunta | null>(null);
  // Mientras el servidor guarda, los botones se apagan (para no mandar dos veces lo mismo).
  const [guardando, empezar] = useTransition();
  const nombre = (id: string) => (id === yo ? "Vos" : nombreEn(grupo, id));
  const pagador = grupo.integrantes.find((i) => i.id === gasto.pagadoPor);
  const fecha = new Intl.DateTimeFormat("es-AR", { day: "numeric", month: "long" }).format(new Date(gasto.fecha));
  const aPasar = partesAPasar(gasto);
  const yoPague = gasto.pagadoPor === yo;
  const miParte = gasto.partes[yo] ?? 0;

  /** Corre una acción del servidor y muestra el error si lo hay. Al volver, la pantalla ya tiene los datos nuevos. */
  function hacer(accion: () => Promise<Resultado>, despues?: () => void) {
    empezar(async () => {
      const r = await intentar(accion);
      setError(r.ok ? "" : r.error);
      if (r.ok) despues?.();
    });
  }

  function borrar() {
    setPregunta({
      titulo: `¿Borrar «${gasto.descripcion}»?`,
      texto: "Se borra para todo el grupo y no se puede deshacer.",
      aceptar: "Borrar",
      alAceptar: () =>
        hacer(
          () => borrarGasto(gasto.id),
          () => router.replace(`/grupos/${gasto.grupoId}`),
        ),
    });
  }

  /** «Ya me pagó», sin que la otra persona haya avisado. Se pregunta porque no tiene vuelta atrás. */
  function yaMePago(de: string, montoCentavos: number) {
    setPregunta({
      titulo: `¿${nombre(de)} ya te pasó ${formatearPesos(montoCentavos)}?`,
      texto: "Su parte queda saldada y no se puede deshacer.",
      aceptar: "Sí, me pagó",
      alAceptar: () => hacer(() => confirmarPago(gasto.id, de)),
    });
  }

  return (
    <Pantalla>
      <BarraSuperior volverA={`/grupos/${gasto.grupoId}`} />
      <Encabezado
        titulo={gasto.descripcion}
        bajada={`${gasto.categoria} · ${fecha} · ${TEXTO_REPARTO[gasto.modo]}`}
      />

      <section className="rounded-3xl bg-vino p-6 text-sobre-vino">
        <p>{yoPague ? "Pagaste vos" : `Pagó ${nombre(gasto.pagadoPor)}`}</p>
        <MontoGrande texto={formatearPesos(gasto.montoCentavos)} />
        {miParte > 0 && <p className="mt-3 text-sm opacity-80">Tu parte: {formatearPesos(miParte)}</p>}
        {gasto.partes[yo] === undefined && (
          <p className="mt-3 text-sm opacity-80">Es de antes de que te sumaras: no tenés parte.</p>
        )}
      </section>

      <MensajeError>{error}</MensajeError>

      {/* Si pagó otra persona y tengo parte: cómo le paso la plata. */}
      {!yoPague && miParte > 0 && (
        <MiParte
          gasto={gasto}
          estadoParte={estadoDeParte(estado, gasto.id, yo)}
          monto={miParte}
          pagador={pagador ?? { nombre: nombreEn(grupo, gasto.pagadoPor), alias: "" }}
          guardando={guardando}
          alAvisar={() => hacer(() => avisarPago(gasto.id))}
        />
      )}

      {aPasar.length > 0 && (
        <Tarjeta className="flex flex-col gap-1">
          <h2 className="mb-2 font-titulo text-xl font-semibold">
            {yoPague ? "Lo que te tienen que pasar" : "Cómo va cada parte"}
          </h2>
          <ul className="flex flex-col divide-y divide-borde">
            {aPasar.map((p) => {
              const est = estadoDeParte(estado, gasto.id, p.de);
              return (
                <li key={p.de} className="flex flex-col gap-2 py-3">
                  <div className="flex items-center justify-between gap-3">
                    <span className="font-semibold">{nombre(p.de)}</span>
                    <span className="font-bold">{formatearPesos(p.montoCentavos)}</span>
                  </div>
                  <EtiquetaEstado estado={est} yoRecibo={yoPague} yoPago={p.de === yo} nombre={nombre(p.de)} />
                  {yoPague && est === "avisado" && (
                    <div className="flex gap-2">
                      <Boton
                        className="flex-1 py-3!"
                        disabled={guardando}
                        onClick={() => hacer(() => confirmarPago(gasto.id, p.de))}
                      >
                        Sí, me llegó
                      </Boton>
                      <Boton
                        variante="secundario"
                        className="py-3!"
                        disabled={guardando}
                        onClick={() => hacer(() => rechazarPago(gasto.id, p.de))}
                      >
                        Todavía no
                      </Boton>
                    </div>
                  )}
                  {yoPague && est === "pendiente" && (
                    <Boton
                      variante="secundario"
                      className="py-3!"
                      disabled={guardando}
                      onClick={() => yaMePago(p.de, p.montoCentavos)}
                    >
                      Ya me pagó
                    </Boton>
                  )}
                </li>
              );
            })}
          </ul>
        </Tarjeta>
      )}

      {gasto.cargadoPor === yo &&
        (puedoBorrarGasto(estado, gasto) ? (
          <Boton variante="suave" onClick={borrar} disabled={guardando} className="self-center text-tinta-suave">
            Borrar este gasto
          </Boton>
        ) : (
          <p className="text-center text-sm text-tinta-suave">
            Este gasto ya tiene pagos, así que no se puede borrar.
          </p>
        ))}

      <Confirmar pregunta={pregunta} alCerrar={() => setPregunta(null)} />
    </Pantalla>
  );
}

function EtiquetaEstado({
  estado,
  yoRecibo,
  yoPago,
  nombre,
}: {
  estado: EstadoParte;
  yoRecibo: boolean;
  yoPago: boolean;
  nombre: string;
}) {
  if (estado === "confirmado") return <p className="text-sm font-semibold text-tinta-suave">✓ Saldado</p>;
  if (estado === "avisado") {
    const texto = yoRecibo
      ? `${nombre} avisó que te pagó. ¿Te llegó?`
      : yoPago
        ? "Avisaste que pagaste. Falta que confirme."
        : "Avisó que pagó. Falta que confirme.";
    return <p className="text-sm font-semibold text-frambuesa">{texto}</p>;
  }
  return <p className="text-sm text-tinta-suave">Pendiente</p>;
}

function MiParte({
  gasto,
  estadoParte,
  monto,
  pagador,
  guardando,
  alAvisar,
}: {
  gasto: GastoGuardado;
  estadoParte: EstadoParte;
  monto: number;
  pagador: Pick<Integrante, "nombre" | "alias">;
  guardando: boolean;
  alAvisar: () => void;
}) {
  if (estadoParte === "confirmado") {
    return (
      <Tarjeta>
        <p className="font-semibold">✓ Listo: {pagador.nombre} confirmó que le llegó tu parte.</p>
      </Tarjeta>
    );
  }

  if (estadoParte === "avisado") {
    return (
      <Tarjeta className="flex flex-col gap-3">
        <p className="font-semibold">Le avisaste a {pagador.nombre} que le pagaste.</p>
        <p className="text-sm text-tinta-suave">Cuando confirme que le llegó, tu parte queda saldada.</p>
        <Boton variante="secundario" onClick={() => avisarPorWhatsApp(gasto, monto, pagador.nombre)}>
          Avisarle por WhatsApp
        </Boton>
      </Tarjeta>
    );
  }

  return (
    <Tarjeta className="flex flex-col gap-4">
      <h2 className="font-titulo text-xl font-semibold">Te toca pasarle a {pagador.nombre}</h2>
      <DatoCopiable etiqueta="Monto" valor={formatearPesos(monto)} copiar={(monto / 100).toFixed(monto % 100 ? 2 : 0).replace(".", ",")} />
      {pagador.alias ? (
        <DatoCopiable etiqueta={`Alias o CVU de ${pagador.nombre}`} valor={pagador.alias} copiar={pagador.alias} />
      ) : (
        <p className="text-sm text-tinta-suave">
          {pagador.nombre} todavía no cargó su alias. Pedíselo, o si le pagaste en efectivo, avisá igual.
        </p>
      )}
      <p className="text-sm text-tinta-suave">
        Copiá los datos y transferile desde tu banco o billetera. Convive no mueve plata.
      </p>
      <AbrirMercadoPago />
      <Boton onClick={alAvisar} disabled={guardando}>
        {guardando ? "Avisando…" : "Ya te pagué"}
      </Boton>
    </Tarjeta>
  );
}

/**
 * Abre WhatsApp con el mensaje escrito. A quién se lo manda lo elige la persona ahí: Convive no
 * guarda teléfonos. El link lleva directo al gasto, donde está «Sí, me llegó».
 */
function avisarPorWhatsApp(gasto: GastoGuardado, monto: number, nombre: string) {
  const link = `${window.location.origin}/grupos/${gasto.grupoId}/gastos/${gasto.id}`;
  const texto = `¡Hola, ${nombre}! Te pasé ${formatearPesos(monto)} por «${gasto.descripcion}». Cuando veas que te llegó, confirmalo en Convive: ${link}`;
  window.open(`https://wa.me/?text=${encodeURIComponent(texto)}`, "_blank", "noopener,noreferrer");
}

/**
 * Abre Mercado Pago para hacer la transferencia. No hay un link oficial que complete el alias y el
 * monto: por eso se copian antes. En Android intenta abrir la app y, si no está, abre la web.
 */
function AbrirMercadoPago() {
  const web = "https://www.mercadopago.com.ar/";
  // «intent:» es la forma de Android de pedir una app por su nombre, con un link de respaldo.
  const app = `intent://home#Intent;scheme=mercadopago;package=com.mercadopago.wallet;S.browser_fallback_url=${encodeURIComponent(web)};end`;

  return (
    <a
      href={web}
      target="_blank"
      rel="noreferrer"
      className="rounded-2xl border border-borde bg-superficie px-6 py-4 text-center font-semibold"
      onClick={(e) => {
        if (!/Android/i.test(navigator.userAgent)) return;
        e.preventDefault();
        window.location.href = app;
      }}
    >
      Abrir Mercado Pago
    </a>
  );
}

function DatoCopiable({ etiqueta, valor, copiar }: { etiqueta: string; valor: string; copiar: string }) {
  const [copiado, setCopiado] = useState(false);
  async function copiarAlPortapapeles() {
    try {
      await navigator.clipboard.writeText(copiar);
      setCopiado(true);
      setTimeout(() => setCopiado(false), 2000);
    } catch {
      // Si el navegador no deja copiar, igual queda el dato a la vista.
    }
  }
  return (
    <div className="flex items-center justify-between gap-3 rounded-2xl bg-rubor px-4 py-3">
      <div className="min-w-0">
        <p className="text-sm text-tinta-suave">{etiqueta}</p>
        <p className="truncate font-bold">{valor}</p>
      </div>
      <button
        type="button"
        onClick={copiarAlPortapapeles}
        className="shrink-0 rounded-full border border-borde bg-superficie px-3 py-1.5 text-sm font-semibold text-frambuesa"
      >
        {copiado ? "¡Copiado!" : "Copiar"}
      </button>
    </div>
  );
}
