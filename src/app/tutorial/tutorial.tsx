"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useState, type ReactNode } from "react";
import { useSesion } from "@/components/useSesion";
import { Boton, Cargando, MontoGrande, Pantalla } from "@/components/ui";
import { aplicar } from "@/lib/datos/almacen";
import { marcarTutorialVisto } from "@/lib/datos/modelo";
import { formatearPesos, porcentajes, repartir, saldos, transferenciasParaSaldar } from "@/lib/reparto";

// Ejemplo fijo, calculado con la misma lógica que usa la app.
const INGRESOS = { vos: 900_000_00, juli: 600_000_00 };
const PCT = porcentajes(INGRESOS);
const ALQUILER = 500_000_00;
const PARTES_ALQUILER = repartir(ALQUILER, INGRESOS);
const GASTOS = [
  { id: "alquiler", montoCentavos: ALQUILER, pagadoPor: "vos", partes: PARTES_ALQUILER },
  { id: "super", montoCentavos: 62_000_00, pagadoPor: "juli", partes: repartir(62_000_00, INGRESOS) },
];
const [TRANSFERENCIA] = transferenciasParaSaldar(saldos(["vos", "juli"], GASTOS));
const A_PASAR = formatearPesos(TRANSFERENCIA?.montoCentavos ?? 0);
/** Se salda gasto por gasto: el ejemplo es la parte de Juli del alquiler, que pagaste vos. */
const PARTE_JULI = formatearPesos(PARTES_ALQUILER.juli);

interface Paso {
  titulo: string;
  texto: string;
  ilustracion: ReactNode;
}

const PASOS: Paso[] = [
  {
    titulo: "Las cuentas de la casa, claras",
    texto:
      "Convive reparte los gastos que comparten, en pareja o con amigos, y les muestra siempre cómo están. Te lo contamos en un minuto.",
    ilustracion: <Personas />,
  },
  {
    titulo: "Cada uno pone según lo que gana",
    texto: `Si vos ganás ${formatearPesos(INGRESOS.vos)} y Juli ${formatearPesos(INGRESOS.juli)}, vos ponés el ${PCT.vos} % y Juli el ${PCT.juli} % de cada gasto. Los demás ven el porcentaje, no tu sueldo.`,
    ilustracion: <Proporcion />,
  },
  {
    titulo: "Tres formas de repartir",
    texto:
      "En pareja arranca según ingresos y con amigos, en partes iguales. En cada gasto lo pueden cambiar.",
    ilustracion: <FormasDeRepartir />,
  },
  {
    titulo: "El saldo, siempre a la vista",
    texto:
      "Cargan los gastos a medida que pasan y Convive suma todo: quién le tiene que pasar cuánto a quién, sin hacer cuentas.",
    ilustracion: <Saldo />,
  },
  {
    titulo: "Saldar es una transferencia",
    texto:
      "Se salda gasto por gasto. Quien tiene que pasar copia el monto y el alias, transfiere desde su banco o billetera y toca «Ya te pagué». Convive no mueve plata ni cobra comisión.",
    ilustracion: <Transferir />,
  },
  {
    titulo: "Confirmás y queda saldado",
    texto:
      "Te llega un aviso a la campanita. Cuando tocás «Sí, me llegó», ese gasto queda saldado. Si no te llegó, avisás y Juli lo revisa.",
    ilustracion: <Confirmar />,
  },
];

/**
 * Tutorial de 6 pasos. Se muestra una sola vez después de crear la cuenta
 * y se puede volver a ver desde el perfil (?desde=perfil).
 */
export function Tutorial() {
  const sesion = useSesion();
  const router = useRouter();
  const desdePerfil = useSearchParams().get("desde") === "perfil";
  const [i, setI] = useState(0);

  if (!sesion) return <Cargando />;
  const paso = PASOS[i];
  const ultimo = i === PASOS.length - 1;

  function terminar() {
    if (!sesion?.usuario.tutorialVisto) aplicar(marcarTutorialVisto);
    router.replace(desdePerfil ? "/perfil" : "/inicio");
  }

  return (
    <Pantalla>
      <div className="flex items-center justify-between">
        <ol className="flex gap-1.5" aria-label={`Paso ${i + 1} de ${PASOS.length}`}>
          {PASOS.map((p, n) => (
            <li
              key={p.titulo}
              className={`h-2 rounded-full transition-all ${n === i ? "w-6 bg-frambuesa" : "w-2 bg-borde"}`}
            />
          ))}
        </ol>
        {!ultimo && (
          <button type="button" onClick={terminar} className="px-1 py-1 font-semibold text-tinta-suave">
            {desdePerfil ? "Cerrar" : "Saltear"}
          </button>
        )}
      </div>

      <div key={i} className="flex flex-1 flex-col gap-6 motion-safe:animate-[aparecer_250ms_ease-out]">
        <div className="flex min-h-56 items-center justify-center">{paso.ilustracion}</div>
        <div className="flex flex-col gap-3">
          <h1 className="font-titulo text-3xl leading-tight font-semibold">{paso.titulo}</h1>
          <p className="text-lg text-tinta-suave">{paso.texto}</p>
        </div>
      </div>

      <div className="flex flex-col gap-2">
        <Boton onClick={ultimo ? terminar : () => setI(i + 1)}>
          {ultimo ? (desdePerfil ? "Listo" : "¡Empecemos!") : "Siguiente"}
        </Boton>
        {i > 0 && (
          <Boton variante="suave" onClick={() => setI(i - 1)}>
            ‹ Atrás
          </Boton>
        )}
      </div>
    </Pantalla>
  );
}

/* Ilustraciones: hechas con los mismos bloques de la app, sin imágenes. Son decorativas. */

function Personas() {
  return (
    <div aria-hidden="true" className="flex -space-x-3">
      {["V", "J", "T"].map((l, n) => (
        <span
          key={l}
          className={`flex h-20 w-20 items-center justify-center rounded-full border-4 border-rubor font-titulo text-3xl font-semibold ${
            ["bg-frambuesa text-sobre-frambuesa", "bg-vino text-sobre-vino", "bg-durazno text-sobre-frambuesa"][n]
          }`}
        >
          {l}
        </span>
      ))}
    </div>
  );
}

function Proporcion() {
  return (
    <div aria-hidden="true" className="w-full rounded-3xl border border-borde bg-superficie p-5">
      <p className="text-sm text-tinta-suave">Alquiler · {formatearPesos(ALQUILER)}</p>
      <div className="mt-3 flex h-4 overflow-hidden rounded-full">
        <span className="bg-frambuesa" style={{ width: `${PCT.vos}%` }} />
        <span className="bg-durazno" style={{ width: `${PCT.juli}%` }} />
      </div>
      <div className="mt-3 flex justify-between font-semibold">
        <span>
          Vos · <span className="font-titulo">{formatearPesos(PARTES_ALQUILER.vos)}</span>
        </span>
        <span>
          Juli · <span className="font-titulo">{formatearPesos(PARTES_ALQUILER.juli)}</span>
        </span>
      </div>
    </div>
  );
}

function FormasDeRepartir() {
  const formas = [
    ["Según ingresos", "Cada uno pone según lo que gana."],
    ["Partes iguales", "Mitad y mitad, o entre todos por igual."],
    ["A mano", "Ustedes eligen el porcentaje."],
  ];
  return (
    <ul aria-hidden="true" className="flex w-full flex-col gap-2">
      {formas.map(([nombre, detalle], n) => (
        <li key={nombre} className="flex items-center gap-3 rounded-2xl border border-borde bg-superficie p-3">
          <span
            className={`shrink-0 rounded-full px-3 py-1 text-sm font-semibold whitespace-nowrap ${
              n === 0 ? "bg-frambuesa text-sobre-frambuesa" : "bg-rubor text-tinta"
            }`}
          >
            {nombre}
          </span>
          <span className="text-sm text-tinta-suave">{detalle}</span>
        </li>
      ))}
    </ul>
  );
}

function Saldo() {
  return (
    <div aria-hidden="true" className="w-full rounded-3xl bg-vino p-6 text-sobre-vino">
      <p>Juli te tiene que pasar</p>
      <MontoGrande texto={A_PASAR} />
      <p className="mt-3 text-sm opacity-80">
        Vos ponés el {PCT.vos} % · Juli el {PCT.juli} %
      </p>
    </div>
  );
}

function Transferir() {
  return (
    <div aria-hidden="true" className="flex w-full flex-col gap-3 rounded-3xl border border-borde bg-superficie p-5">
      {[
        ["Parte de Juli del alquiler", PARTE_JULI],
        ["Tu alias", "vos.casa.mp"],
      ].map(([etiqueta, valor]) => (
        <div key={etiqueta} className="flex items-center justify-between rounded-2xl bg-rubor px-4 py-3">
          <div>
            <p className="text-sm text-tinta-suave">{etiqueta}</p>
            <p className="font-semibold">{valor}</p>
          </div>
          <span className="rounded-full border border-borde bg-superficie px-3 py-1 text-sm font-semibold text-frambuesa">
            Copiar
          </span>
        </div>
      ))}
      <span className="rounded-2xl bg-frambuesa py-3 text-center font-bold text-sobre-frambuesa">Ya te pagué</span>
    </div>
  );
}

function Confirmar() {
  return (
    <div aria-hidden="true" className="flex w-full flex-col gap-3">
      <div className="rounded-3xl border border-frambuesa/50 bg-superficie p-4">
        <p>
          <span className="mr-2 inline-block h-2 w-2 rounded-full bg-frambuesa align-middle" />
          Juli avisó que te pagó su parte de «Alquiler»: {PARTE_JULI}.
        </p>
        <div className="mt-3 flex gap-2">
          <span className="flex-1 rounded-2xl bg-frambuesa py-2 text-center font-bold text-sobre-frambuesa">
            Sí, me llegó
          </span>
          <span className="flex-1 rounded-2xl border border-borde py-2 text-center font-bold">Todavía no</span>
        </div>
      </div>
      <div className="rounded-3xl border border-borde/60 bg-superficie/40 p-4">
        <div className="flex justify-between">
          <p className="font-bold text-tinta-suave">Alquiler</p>
          <p className="font-titulo text-xl font-semibold text-tinta-suave line-through decoration-2">
            {formatearPesos(ALQUILER)}
          </p>
        </div>
        <p className="mt-1 text-sm font-semibold text-tinta-suave">✓ Saldado</p>
      </div>
    </div>
  );
}
