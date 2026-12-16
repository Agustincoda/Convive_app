"use client";

import { useState, useTransition, type FormEvent, type ReactNode } from "react";
import { BarraSuperior } from "@/front/barra";
import { CampoMonto } from "@/front/campo-monto";
import { intentar } from "@/front/intentar";
import { useReinicioAlSalir } from "@/front/useReinicioAlSalir";
import { avisarQueSale, useSesion } from "@/front/useSesion";
import { BotonEnviar } from "@/front/boton-enviar";
import { Boton, Campo, Cargando, Encabezado, MensajeError, Pantalla, Tarjeta } from "@/front/ui";
import { cerrarSesion, editarPerfil } from "@/back/acciones/cuenta";
import type { Usuario } from "@/reglas/modelo";
import { formatearEntrada } from "@/reglas/moneda";
import { parsearMonto } from "@/reglas/reparto";
import { TuPlan } from "./plan";

/** Perfil: datos que se usan en todos los grupos, plan (Gratis o Premium) y cerrar sesión. */
export function Perfil({ precioPremium, pie }: { precioPremium: number | null; pie: ReactNode }) {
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
      <TuPlan usuario={usuario} precio={precioPremium} />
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
      {pie}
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
          maxLength={30}
        />
        <MensajeError>{error}</MensajeError>
        {guardado && (
          <p role="status" className="text-sm font-semibold text-frambuesa">
            ✓ Listo, se actualizó en todos tus grupos.
          </p>
        )}
        <BotonEnviar variante="secundario" disabled={guardando}>
          {guardando ? "Guardando…" : "Guardar cambios"}
        </BotonEnviar>
      </form>
    </Tarjeta>
  );
}
