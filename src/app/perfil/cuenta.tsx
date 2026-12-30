"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { borrarMiCuenta, cerrarSesion } from "@/back/acciones/cuenta";
import { Confirmar, type Pregunta } from "@/front/confirmar";
import { intentar } from "@/front/intentar";
import { avisarQueSale } from "@/front/useSesion";
import { Boton, MensajeError, Tarjeta } from "@/front/ui";
import { nombreEn, partesPorPasar, situacionPara, type Estado, type Usuario } from "@/reglas/modelo";
import { formatearPesos } from "@/reglas/reparto";

/** Quién sos en Convive: el nombre que ven los demás y la cuenta con la que entrás. */
export function QuienSos({ usuario }: { usuario: Usuario }) {
  const desde = new Intl.DateTimeFormat("es-AR", {
    month: "long",
    year: "numeric",
    timeZone: "America/Argentina/Buenos_Aires",
  }).format(new Date(usuario.creadoEn));
  return (
    <Tarjeta className="flex items-center gap-4">
      <span
        aria-hidden="true"
        className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full bg-rubor font-titulo text-3xl font-semibold text-frambuesa"
      >
        {usuario.nombre.charAt(0).toUpperCase()}
      </span>
      <div className="min-w-0">
        <h2 className="font-titulo text-2xl font-semibold wrap-anywhere">{usuario.nombre}</h2>
        {usuario.email && <p className="wrap-anywhere">{usuario.email}</p>}
        <p className="text-sm text-tinta-suave">Entrás con Google</p>
        <p className="text-sm text-tinta-suave">En Convive desde {desde}</p>
      </div>
    </Tarjeta>
  );
}

/** Cerrar sesión y borrar la cuenta. */
export function SalirDeConvive({ estado, usuario }: { estado: Estado; usuario: Usuario }) {
  const [pregunta, setPregunta] = useState<Pregunta | null>(null);
  const [error, setError] = useState("");
  const [saliendo, empezar] = useTransition();

  function borrar() {
    setError("");
    empezar(async () => {
      // Si sale bien, no vuelve: el servidor manda a la bienvenida.
      const r = await intentar(() => {
        avisarQueSale();
        return borrarMiCuenta();
      });
      if (r && !r.ok) setError(r.error);
    });
  }

  return (
    <section className="flex flex-col items-center gap-2">
      <Boton
        variante="suave"
        className="text-tinta-suave"
        disabled={saliendo}
        onClick={() => {
          avisarQueSale();
          empezar(() => cerrarSesion());
        }}
      >
        Cerrar sesión
      </Boton>
      <Boton
        variante="suave"
        className="text-tinta-suave"
        disabled={saliendo}
        onClick={() => setPregunta(preguntaParaBorrar(estado, usuario, borrar))}
      >
        Borrar mi cuenta
      </Boton>
      <MensajeError>{error}</MensajeError>
      <Confirmar pregunta={pregunta} alCerrar={() => setPregunta(null)} />
    </section>
  );
}

/** Con pagos sin pasar, el cartel dice cuáles son y no deja seguir. La base lo vuelve a revisar. */
function preguntaParaBorrar(estado: Estado, usuario: Usuario, borrar: () => void): Pregunta {
  const faltan = partesPorPasar(estado);
  if (faltan.length > 0) {
    return {
      titulo: faltan.length === 1 ? "Te falta pasar un pago" : `Te falta pasar ${faltan.length} pagos`,
      texto: (
        <>
          <p>
            {faltan.length === 1
              ? "Para borrar tu cuenta, primero pasalo y avisá «Ya te pagué» en el gasto."
              : "Para borrar tu cuenta, primero pasalos y avisá «Ya te pagué» en cada gasto."}
          </p>
          <ul className="mt-2 max-h-60 divide-y divide-borde overflow-y-auto">
            {faltan.map(({ gasto, montoCentavos }) => {
              const grupo = estado.grupos.find((g) => g.id === gasto.grupoId);
              return (
                <li key={gasto.id}>
                  <Link
                    href={`/grupos/${gasto.grupoId}/gastos/${gasto.id}`}
                    className="flex items-center justify-between gap-3 py-3 text-tinta"
                  >
                    <span className="min-w-0">
                      <span className="block font-semibold wrap-anywhere">{gasto.descripcion}</span>
                      <span className="block text-sm wrap-anywhere text-tinta-suave">
                        {grupo && `A ${nombreEn(grupo, gasto.pagadoPor)} · ${grupo.nombre}`}
                      </span>
                    </span>
                    <span className="font-titulo font-semibold whitespace-nowrap">{formatearPesos(montoCentavos)} ›</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </>
      ),
    };
  }

  const meTienenQuePasar = estado.gastos.reduce((total, g) => {
    const s = situacionPara(estado, g, usuario.id);
    return s.tipo === "me_tienen_que_pasar" ? total + s.montoCentavos : total;
  }, 0);
  return {
    titulo: "¿Borrar tu cuenta?",
    texto: (
      <div className="flex flex-col gap-2">
        <p>Salís de todos tus grupos y se borran tu nombre, tu ingreso y tu alias. No se puede deshacer.</p>
        {meTienenQuePasar > 0 && (
          <p className="font-semibold text-tinta">
            Todavía te tienen que pasar {formatearPesos(meTienenQuePasar)}: si te vas, queda como saldado.
          </p>
        )}
        {usuario.plan === "premium" && <p className="font-semibold text-tinta">También perdés Premium.</p>}
      </div>
    ),
    aceptar: "Borrar",
    alAceptar: borrar,
  };
}
