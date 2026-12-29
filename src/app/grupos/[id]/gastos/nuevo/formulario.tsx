"use client";

import { useParams, useRouter } from "next/navigation";
import { useRef, useState, useTransition, type FormEvent } from "react";
import { CampoMonto } from "@/front/campo-monto";
import { anotarGastoCargado } from "@/front/gasto-cargado";
import { intentar } from "@/front/intentar";
import { useReinicioAlSalir } from "@/front/useReinicioAlSalir";
import { useSesion } from "@/front/useSesion";
import { BotonEnviar } from "@/front/boton-enviar";
import { BotonLink, Campo, Cargando, Encabezado, MensajeError, Opciones, Pantalla, Tarjeta, textoDeError } from "@/front/ui";
import { cargarGasto } from "@/back/acciones/gastos";
import {
  CATEGORIAS,
  calcularPartes,
  faltaParaProporcional,
  formatearPorcentaje,
  miIdEn,
  repartoSugerido,
  sumaDePorcentajes,
  type Grupo,
  type TipoReparto,
} from "@/reglas/modelo";
import { formatearPesos, parsearMonto } from "@/reglas/reparto";

export function FormularioGasto() {
  const { id } = useParams<{ id: string }>();
  const sesion = useSesion();
  const [vuelta, terminar] = useReinicioAlSalir();
  if (!sesion) return <Cargando />;

  const grupo = sesion.estado.grupos.find((g) => g.id === id);
  const yo = grupo ? miIdEn(sesion.estado, grupo) : null;
  if (!grupo || !yo) {
    return (
      <Pantalla centrada>
        <Encabezado titulo="No encontramos este grupo" />
        <BotonLink href="/inicio">Ir al inicio</BotonLink>
      </Pantalla>
    );
  }
  // Componente aparte para que sus estados arranquen con los datos del grupo ya cargados.
  return <Formulario key={vuelta} grupo={grupo} yo={yo} alGuardar={terminar} />;
}

function Formulario({ grupo, yo, alGuardar }: { grupo: Grupo; yo: string; alGuardar: () => void }) {
  const router = useRouter();
  const integrantes = grupo.integrantes;
  const nombre = (id: string) => (id === yo ? "Vos" : (integrantes.find((i) => i.id === id)?.nombre ?? ""));
  const falta = faltaParaProporcional(grupo, yo);

  const [descripcion, setDescripcion] = useState("");
  const [monto, setMonto] = useState("");
  const [categoria, setCategoria] = useState<string>("Súper");
  const [quienPago, setPagadoPor] = useState(yo);
  // Si justo se fue del grupo quien estaba elegido, volvemos a «Vos».
  const pagadoPor = integrantes.some((i) => i.id === quienPago) ? quienPago : yo;
  const [modo, setModo] = useState<TipoReparto>(() => repartoSugerido(grupo));
  const [porcentajes, setPorcentajes] = useState<Record<string, string>>(() => {
    const parejo = Math.floor(100 / integrantes.length);
    return Object.fromEntries(
      integrantes.map((i, n) => [i.id, String(n === 0 ? 100 - parejo * (integrantes.length - 1) : parejo)]),
    );
  });
  const [error, setError] = useState("");
  const [guardando, empezar] = useTransition();
  // El botón recién se apaga cuando React redibuja: esto frena un segundo toque en el mismo instante,
  // que cargaría el gasto dos veces.
  const enviando = useRef(false);

  const montoCentavos = monto.trim() ? parsearMonto(monto) : null;
  // Solo los de hoy: el grupo puede cambiar con el formulario abierto.
  const pctNumeros = Object.fromEntries(
    integrantes.map((i) => [i.id, Number((porcentajes[i.id] ?? "").replace(",", ".")) || 0]),
  );
  const sumaPct = sumaDePorcentajes(Object.values(pctNumeros));

  // Vista previa: cuánto pone cada uno, con la misma cuenta que se va a guardar.
  let partes: Record<string, number> | null = null;
  let motivoSinVista = "";
  if (montoCentavos && montoCentavos > 0) {
    try {
      partes = calcularPartes(grupo, montoCentavos, modo, pctNumeros);
    } catch (e) {
      motivoSinVista = textoDeError(e);
    }
  }

  function guardar(e: FormEvent) {
    e.preventDefault();
    if (!monto.trim() || montoCentavos === null) {
      return setError("Escribí el monto, por ejemplo 150.000.");
    }
    if (enviando.current) return;
    enviando.current = true;
    // Las partes las vuelve a calcular el servidor: acá solo se manda lo que se eligió.
    empezar(async () => {
      const r = await intentar(() =>
        cargarGasto(grupo.id, {
          descripcion,
          categoria,
          montoCentavos,
          pagadoPor,
          modo,
          porcentajes: pctNumeros,
          partesVistas: partes ?? undefined,
        }),
      );
      if (!r.ok) {
        enviando.current = false;
        return setError(r.error);
      }
      alGuardar();
      anotarGastoCargado({ grupoId: grupo.id, descripcion: descripcion.trim() });
      router.push(`/grupos/${grupo.id}`);
    });
  }

  return (
    <Pantalla>
      <Encabezado volverA={`/grupos/${grupo.id}`} titulo="Nuevo gasto" bajada={grupo.nombre} />
      <form onSubmit={guardar} onChange={() => setError("")} className="flex flex-col gap-6">
        <Campo
          id="descripcion"
          etiqueta="¿En qué fue?"
          placeholder="Súper del sábado"
          value={descripcion}
          onChange={(e) => setDescripcion(e.target.value)}
          maxLength={60}
          autoFocus
        />
        <CampoMonto
          id="monto"
          etiqueta="¿Cuánto fue?"
          placeholder="150.000"
          valor={monto}
          alCambiar={setMonto}
        />
        <Opciones
          etiqueta="Categoría"
          valor={categoria}
          alCambiar={setCategoria}
          opciones={CATEGORIAS.map((c) => ({ valor: c, texto: c }))}
        />
        {integrantes.length > 1 && (
          <Opciones
            etiqueta="¿Quién pagó?"
            valor={pagadoPor}
            alCambiar={setPagadoPor}
            opciones={integrantes.map((i) => ({ valor: i.id, texto: nombre(i.id) }))}
          />
        )}
        {integrantes.length > 1 && (
          <div className="flex flex-col gap-2">
            <Opciones<TipoReparto>
              etiqueta="¿Cómo lo reparten?"
              valor={modo}
              alCambiar={setModo}
              opciones={[
                { valor: "proporcional", texto: "Según ingresos", deshabilitada: Boolean(falta) },
                { valor: "igualitario", texto: "Partes iguales" },
                { valor: "manual", texto: "A mano" },
              ]}
            />
            {falta && <p className="text-sm text-tinta-suave">{falta}</p>}
          </div>
        )}

        {modo === "manual" && integrantes.length > 1 && (
          <Tarjeta className="flex flex-col gap-3">
            <p className="font-semibold">¿Qué porcentaje pone cada uno?</p>
            {integrantes.map((i) => (
              <label key={i.id} className="flex items-center justify-between gap-3">
                <span>{nombre(i.id)}</span>
                <span className="flex items-center gap-1">
                  <input
                    inputMode="decimal"
                    aria-label={`Porcentaje de ${nombre(i.id)}`}
                    className="w-20 rounded-xl border border-borde bg-superficie px-3 py-2 text-right outline-none focus:border-frambuesa"
                    value={porcentajes[i.id] ?? ""}
                    onChange={(e) => setPorcentajes((p) => ({ ...p, [i.id]: e.target.value }))}
                  />
                  %
                </span>
              </label>
            ))}
            <p className={`text-sm ${sumaPct === 100 ? "text-tinta-suave" : "font-semibold text-frambuesa"}`}>
              Suman {formatearPorcentaje(sumaPct)} %{sumaPct === 100 ? "" : " (tienen que sumar 100 %)"}
            </p>
          </Tarjeta>
        )}

        {partes && integrantes.length > 1 && (
          <Tarjeta className="flex flex-col gap-2">
            <p className="font-semibold">Así queda</p>
            <ul className="flex flex-col gap-1">
              {integrantes.map((i) => (
                <li key={i.id} className="flex justify-between">
                  <span>{i.id === yo ? "Vos ponés" : `${i.nombre} pone`}</span>
                  <span className="font-bold">{formatearPesos(partes[i.id] ?? 0)}</span>
                </li>
              ))}
            </ul>
          </Tarjeta>
        )}
        {!partes && motivoSinVista && modo !== "manual" && <MensajeError>{motivoSinVista}</MensajeError>}

        <MensajeError>{error}</MensajeError>
        <BotonEnviar disabled={guardando}>
          {guardando ? "Guardando…" : "Guardar gasto"}
        </BotonEnviar>
      </form>
    </Pantalla>
  );
}
