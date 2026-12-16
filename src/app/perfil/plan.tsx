"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { comprarPremium } from "@/back/acciones/premium";
import { intentar } from "@/front/intentar";
import { MensajeError, Tarjeta } from "@/front/ui";
import { LIMITE_GRUPOS, SALDADOS_A_MOSTRAR, type Usuario } from "@/reglas/modelo";
import { formatearPesos } from "@/reglas/reparto";

const BENEFICIOS_PREMIUM = [
  "Todos los grupos que quieras: tu casa, tus amigos, un viaje.",
  "El historial completo de gastos saldados.",
];

/** Qué plan tiene y, si es el gratis, la compra de Premium. Sin precio, todavía no se vende. */
export function TuPlan({ usuario, precio }: { usuario: Usuario; precio: number | null }) {
  if (usuario.plan === "premium") {
    return (
      <section id="premium" className="rounded-3xl bg-vino p-6 text-sobre-vino" aria-label="Tu plan">
        <p className="text-sm opacity-80">Tu plan</p>
        <p className="font-titulo text-3xl font-semibold">Premium ✓</p>
        <ListaBeneficios />
      </section>
    );
  }

  return (
    <>
      <Tarjeta className="flex flex-col gap-2">
        <h2 className="font-titulo text-xl font-semibold">Tu plan: Gratis</h2>
        <ul className="flex flex-col gap-1 text-tinta-suave">
          <li>
            {LIMITE_GRUPOS.gratis} grupo, con todos los gastos y el saldo.
          </li>
          <li>Los últimos {SALDADOS_A_MOSTRAR} gastos saldados.</li>
        </ul>
      </Tarjeta>

      <section id="premium" className="flex flex-col gap-4 rounded-3xl bg-vino p-6 text-sobre-vino">
        <div>
          <h2 className="font-titulo text-3xl font-semibold">Convive Premium</h2>
          <p className="mt-1 opacity-80">Es una compra única: la hacés una vez y te queda.</p>
        </div>
        <ListaBeneficios />
        {precio === null ? (
          <p className="rounded-2xl bg-sobre-vino/10 p-4 font-semibold">Todavía no se puede comprar. Falta poco.</p>
        ) : (
          <Comprar precio={precio} />
        )}
      </section>
    </>
  );
}

function Comprar({ precio }: { precio: number }) {
  const [error, setError] = useState("");
  const [yendo, empezar] = useTransition();

  function comprar() {
    setError("");
    empezar(async () => {
      // Si sale bien, no vuelve: el servidor manda a Mercado Pago.
      const r = await intentar(comprarPremium, "Se cortó la conexión. No se cobró nada: probá de nuevo.");
      if (r && !r.ok) setError(r.error);
    });
  }

  return (
    <div className="flex flex-col gap-3">
      <p>
        <span className="font-titulo text-4xl font-semibold whitespace-nowrap">{formatearPesos(precio)}</span>{" "}
        <span className="opacity-80">precio final</span>
      </p>
      <button
        type="button"
        onClick={comprar}
        disabled={yendo}
        className="rounded-2xl bg-sobre-vino px-6 py-4 text-center font-bold text-vino transition disabled:opacity-50"
      >
        {yendo ? "Abriendo Mercado Pago…" : "Comprar Premium"}
      </button>
      {error && <MensajeError>{error}</MensajeError>}
      <p className="text-sm opacity-80">
        Pagás en Mercado Pago. Tenés 10 días para arrepentirte y te devolvemos todo. Al comprar aceptás los{" "}
        <Link href="/terminos" className="underline underline-offset-2">
          términos
        </Link>
        .
      </p>
    </div>
  );
}

function ListaBeneficios() {
  return (
    <ul className="mt-3 flex flex-col gap-2">
      {BENEFICIOS_PREMIUM.map((b) => (
        <li key={b} className="flex gap-2">
          <span aria-hidden="true">✓</span>
          {b}
        </li>
      ))}
      <li className="flex gap-2 opacity-70">
        <span aria-hidden="true">·</span>
        Próximamente: metas de ahorro y exportar a Excel.
      </li>
    </ul>
  );
}
