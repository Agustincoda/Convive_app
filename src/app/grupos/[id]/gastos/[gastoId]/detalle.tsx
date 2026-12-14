"use client";

import { useParams, useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import { BarraSuperior } from "@/components/barra";
import { useSesion } from "@/components/useSesion";
import {
  Boton,
  BotonLink,
  Cargando,
  Encabezado,
  MensajeError,
  MontoGrande,
  Pantalla,
  Tarjeta,
  textoDeError,
} from "@/components/ui";
import { aplicar } from "@/lib/datos/almacen";
import {
  TEXTO_REPARTO,
  avisarPago,
  borrarGasto,
  confirmarPago,
  estadoDeParte,
  integrantesDe,
  miIdEn,
  partesAPasar,
  rechazarPago,
  type Entorno,
  type Estado,
  type EstadoParte,
  type GastoGuardado,
  type Integrante,
} from "@/lib/datos/modelo";
import { MODO_PRUEBA } from "@/lib/prueba";
import { formatearPesos } from "@/lib/reparto";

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

  return <Detalle estado={estado} gasto={gasto} integrantes={integrantesDe(estado, grupo)} yo={yo} />;
}

function Detalle({
  estado,
  gasto,
  integrantes,
  yo,
}: {
  estado: Estado;
  gasto: GastoGuardado;
  integrantes: Integrante[];
  yo: string;
}) {
  const router = useRouter();
  const [error, setError] = useState("");
  const persona = (id: string) => integrantes.find((i) => i.id === id);
  const nombre = (id: string) => (id === yo ? "Vos" : (persona(id)?.nombre ?? "Alguien"));
  const pagador = persona(gasto.pagadoPor);
  const fecha = new Intl.DateTimeFormat("es-AR", { day: "numeric", month: "long" }).format(new Date(gasto.fecha));
  const aPasar = partesAPasar(gasto);
  const yoPague = gasto.pagadoPor === yo;
  const miParte = gasto.partes[yo] ?? 0;

  /** Corre una operación y muestra el error si la hay. */
  function hacer(op: (s: Estado, ent: Entorno) => Estado) {
    try {
      aplicar(op);
      setError("");
    } catch (e) {
      setError(textoDeError(e));
    }
  }

  function borrar() {
    if (!window.confirm(`¿Borrar «${gasto.descripcion}»?`)) return;
    try {
      aplicar((s) => borrarGasto(s, gasto.id));
      router.replace(`/grupos/${gasto.grupoId}`);
    } catch (e) {
      setError(textoDeError(e));
    }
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
      </section>

      <MensajeError>{error}</MensajeError>

      {/* Si pagó otra persona y tengo parte: cómo le paso la plata. */}
      {!yoPague && miParte > 0 && pagador && (
        <MiParte
          estadoParte={estadoDeParte(estado, gasto.id, yo)}
          monto={miParte}
          pagador={pagador}
          alAvisar={() => hacer((s, ent) => avisarPago(s, gasto.id, yo, ent))}
          prueba={
            !pagador.usuarioId && {
              confirmar: () => hacer((s, ent) => confirmarPago(s, gasto.id, yo, gasto.pagadoPor, ent)),
              rechazar: () => hacer((s, ent) => rechazarPago(s, gasto.id, yo, gasto.pagadoPor, ent)),
            }
          }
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
              const deEsManual = !persona(p.de)?.usuarioId;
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
                        onClick={() => hacer((s, ent) => confirmarPago(s, gasto.id, p.de, yo, ent))}
                      >
                        Sí, me llegó
                      </Boton>
                      <Boton
                        variante="secundario"
                        className="py-3!"
                        onClick={() => hacer((s, ent) => rechazarPago(s, gasto.id, p.de, yo, ent))}
                      >
                        Todavía no
                      </Boton>
                    </div>
                  )}
                  {yoPague && est === "pendiente" && (
                    <div className="flex flex-col gap-2">
                      <Boton
                        variante="secundario"
                        className="py-3!"
                        onClick={() => hacer((s, ent) => confirmarPago(s, gasto.id, p.de, yo, ent))}
                      >
                        Ya me pagó
                      </Boton>
                      {MODO_PRUEBA && deEsManual && (
                        <ParaProbar>
                          <Boton
                            variante="suave"
                            onClick={() => hacer((s, ent) => avisarPago(s, gasto.id, p.de, ent))}
                          >
                            Simular que {nombre(p.de)} avisó que te pagó
                          </Boton>
                        </ParaProbar>
                      )}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </Tarjeta>
      )}

      {estado.pagos.some((p) => p.gastoId === gasto.id) ? (
        <p className="text-center text-sm text-tinta-suave">
          Este gasto ya tiene pagos, así que no se puede borrar.
        </p>
      ) : (
        <Boton variante="suave" onClick={borrar} className="self-center text-tinta-suave">
          Borrar este gasto
        </Boton>
      )}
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
  estadoParte,
  monto,
  pagador,
  alAvisar,
  prueba,
}: {
  estadoParte: EstadoParte;
  monto: number;
  pagador: Integrante;
  alAvisar: () => void;
  prueba: false | { confirmar: () => void; rechazar: () => void };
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
        <p className="text-sm text-tinta-suave">Cuando confirme que le llegó, este gasto queda saldado.</p>
        {MODO_PRUEBA && prueba && (
          <ParaProbar>
            <Boton variante="suave" onClick={prueba.confirmar}>
              Simular que {pagador.nombre} confirmó
            </Boton>
            <Boton variante="suave" onClick={prueba.rechazar}>
              Simular que a {pagador.nombre} no le llegó
            </Boton>
          </ParaProbar>
        )}
      </Tarjeta>
    );
  }

  return (
    <Tarjeta className="flex flex-col gap-4">
      <h2 className="font-titulo text-xl font-semibold">Te toca pasarle a {pagador.nombre}</h2>
      <DatoCopiable etiqueta="Monto" valor={formatearPesos(monto, monto % 100 !== 0)} copiar={(monto / 100).toFixed(monto % 100 ? 2 : 0).replace(".", ",")} />
      {pagador.alias ? (
        <DatoCopiable etiqueta={`Alias o CVU de ${pagador.nombre}`} valor={pagador.alias} copiar={pagador.alias} />
      ) : (
        <p className="text-sm text-tinta-suave">
          {pagador.nombre} todavía no cargó su alias. Pedíselo, o si le pagaste en efectivo, avisá igual.
        </p>
      )}
      <p className="text-sm text-tinta-suave">
        Transferile desde tu banco o billetera. Convive no mueve plata.
      </p>
      <Boton onClick={alAvisar}>Ya te pagué</Boton>
    </Tarjeta>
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

/** Caja punteada para los botones que simulan a los integrantes sin app (ver lib/prueba.ts). */
function ParaProbar({ children }: { children: ReactNode }) {
  return (
    <div className="flex flex-col items-start rounded-2xl border border-dashed border-durazno px-3 py-2">
      <p className="text-xs font-semibold text-durazno">Para probar (todavía no tienen la app)</p>
      {children}
    </div>
  );
}
