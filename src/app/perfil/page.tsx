"use client";

import { useState, useTransition, type FormEvent } from "react";
import { BarraSuperior } from "@/components/barra";
import { CampoMonto } from "@/components/campo-monto";
import { intentar } from "@/components/intentar";
import { useReinicioAlSalir } from "@/components/useReinicioAlSalir";
import { avisarQueSale, useSesion } from "@/components/useSesion";
import { Boton, Campo, Cargando, Encabezado, MensajeError, Pantalla, Tarjeta } from "@/components/ui";
import { cerrarSesion, editarPerfil } from "@/lib/datos/acciones";
import { LIMITE_GRUPOS, SALDADOS_A_MOSTRAR, type Usuario } from "@/lib/datos/modelo";
import { formatearEntrada } from "@/lib/moneda";
import { parsearMonto } from "@/lib/reparto";

/** Perfil: datos que se usan en todos los grupos, plan (Gratis o Premium) y cerrar sesión. */
export default function Perfil() {
  const sesion = useSesion();
  const [saliendo, empezar] = useTransition();
  const [vuelta, terminar] = useReinicioAlSalir();
  if (!sesion) return <Cargando />;
  const { usuario } = sesion;

  return (
    <Pantalla>
      <BarraSuperior volverA="/inicio" textoVolver="Mis grupos" />
      <Encabezado
        titulo="Tu perfil"
        bajada={usuario.email ? `Entrás con Google: ${usuario.email}` : "Entrás con Google."}
      />
      <TusDatos key={vuelta} usuario={usuario} alGuardar={terminar} />
      <TuPlan usuario={usuario} />
      <Boton
        variante="suave"
        className="self-center text-tinta-suave"
        disabled={saliendo}
        onClick={() => {
          avisarQueSale();
          empezar(() => cerrarSesion());
        }}
      >
        Cerrar sesión
      </Boton>
    </Pantalla>
  );
}

/** Pasa centavos al texto que muestra el campo de monto: 90000000 → "900.000". */
function textoDeMonto(centavos: number | null): string {
  if (centavos === null) return "";
  return formatearEntrada(String(centavos / 100).replace(".", ","));
}

function TusDatos({ usuario, alGuardar }: { usuario: Usuario; alGuardar: () => void }) {
  const [nombre, setNombre] = useState(usuario.nombre);
  const [ingreso, setIngreso] = useState(textoDeMonto(usuario.ingresoCentavos));
  const [alias, setAlias] = useState(usuario.alias);
  const [error, setError] = useState("");
  const [guardado, setGuardado] = useState(false);
  const [guardando, empezar] = useTransition();

  function cambiar<T>(set: (v: T) => void) {
    return (v: T) => {
      set(v);
      setGuardado(false);
    };
  }

  function guardar(e: FormEvent) {
    e.preventDefault();
    const ingresoCentavos = ingreso.trim() ? parsearMonto(ingreso) : null;
    if (ingreso.trim() && ingresoCentavos === null) {
      return setError("Escribí el ingreso como un monto, por ejemplo 900.000.");
    }
    setError("");
    empezar(async () => {
      const r = await intentar(() => editarPerfil({ nombre, ingresoCentavos, alias }));
      if (!r.ok) return setError(r.error);
      setGuardado(true);
      alGuardar();
    });
  }

  return (
    <Tarjeta>
      <form onSubmit={guardar} className="flex flex-col gap-5">
        <h2 className="font-titulo text-xl font-semibold">Tus datos</h2>
        <Campo
          id="nombre"
          etiqueta="Nombre"
          autoComplete="given-name"
          value={nombre}
          onChange={(e) => cambiar(setNombre)(e.target.value)}
          maxLength={40}
        />
        <CampoMonto
          id="ingreso"
          etiqueta="Lo que ganás por mes"
          placeholder="900.000"
          valor={ingreso}
          alCambiar={cambiar(setIngreso)}
          ayuda="Se usa en los gastos nuevos que se repartan según ingresos. Los que ya están cargados no cambian. Los demás ven tu porcentaje, no el monto; quien conoce su propio ingreso podría calcularlo."
        />
        <Campo
          id="alias"
          etiqueta="Tu alias o CVU"
          placeholder="juli.casa.mp"
          autoComplete="off"
          value={alias}
          onChange={(e) => cambiar(setAlias)(e.target.value)}
          maxLength={60}
        />
        <MensajeError>{error}</MensajeError>
        {guardado && (
          <p role="status" className="text-sm font-semibold text-frambuesa">
            ✓ Listo, se actualizó en todos tus grupos.
          </p>
        )}
        <Boton type="submit" variante="secundario" disabled={guardando}>
          {guardando ? "Guardando…" : "Guardar cambios"}
        </Boton>
      </form>
    </Tarjeta>
  );
}

const BENEFICIOS_PREMIUM = [
  "Todos los grupos que quieras: tu casa, tus amigos, un viaje.",
  "El historial completo de gastos saldados.",
];

function TuPlan({ usuario }: { usuario: Usuario }) {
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
        <p className="rounded-2xl bg-sobre-vino/10 p-4 font-semibold">Todavía no se puede comprar. Falta poco.</p>
      </section>
    </>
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
