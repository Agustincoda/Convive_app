"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { BarraSuperior } from "@/front/barra";
import { Confirmar, type Pregunta } from "@/front/confirmar";
import { AvisoGastoCargado } from "@/front/gasto-cargado";
import { GuiaPrimerosPasos, marcarQueCompartio } from "@/front/guia";
import { intentar } from "@/front/intentar";
import { useSesion } from "@/front/useSesion";
import { Boton, BotonLink, Cargando, Encabezado, MensajeError, MontoGrande, Pantalla, Tarjeta } from "@/front/ui";
import { type Resultado } from "@/back/acciones/comun";
import { borrarGrupo, salirDeGrupo } from "@/back/acciones/grupos";
import {
  formatearFecha,
  gastosDe,
  miIdEn,
  puedeSalir,
  soyAnfitrion,
  rutaDeInvitacion,
  pagosConfirmados,
  situacionEnCero,
  situacionPara,
  listaDeGastos,
  puedeVerHistorialCompleto,
  SALDADOS_A_MOSTRAR,
  type Estado,
  type GastoGuardado,
  type Grupo,
  type Integrante,
  type SituacionGasto,
} from "@/reglas/modelo";
import { cuentasConCadaUno, formatearPesos } from "@/reglas/reparto";

export function VistaGrupo() {
  const { id } = useParams<{ id: string }>();
  const sesion = useSesion();
  if (!sesion) return <Cargando />;

  const { estado } = sesion;
  const grupo = estado.grupos.find((g) => g.id === id);
  const yo = grupo ? miIdEn(estado, grupo) : null;

  if (!grupo || !yo) {
    return (
      <Pantalla centrada>
        <Encabezado titulo="No encontramos este grupo" bajada="Puede que se haya borrado o que el link esté mal." />
        <BotonLink href="/inicio">Ir al inicio</BotonLink>
      </Pantalla>
    );
  }

  const integrantes = grupo.integrantes;
  // También los que se fueron, para que sus gastos viejos sigan mostrando el nombre.
  const nombres = Object.fromEntries(
    [...grupo.seFueron, ...integrantes].map((i) => [i.id, i.id === yo ? "Vos" : i.nombre]),
  );
  const gastos = gastosDe(estado, grupo.id);
  const lista = listaDeGastos(estado, grupo.id);

  return (
    <Pantalla>
      <BarraSuperior volverA="/inicio" textoVolver="Mis grupos" />
      <Encabezado
        titulo={grupo.nombre}
        bajada={grupo.tipo === "pareja" ? "En pareja" : `Grupo de ${integrantes.length}`}
      />

      <AvisoGastoCargado grupoId={grupo.id} />

      <BloqueSaldo
        estado={estado}
        yo={yo}
        integrantes={integrantes}
        gastos={gastos}
        nombres={nombres}
        grupo={grupo}
      />

      <GuiaPrimerosPasos estado={estado} grupo={grupo} />

      <BotonLink href={`/grupos/${grupo.id}/gastos/nuevo`}>+ Cargar un gasto</BotonLink>

      <Integrantes grupo={grupo} yo={yo} />

      <section className="flex flex-col gap-3">
        <h2 className="font-titulo text-xl font-semibold">Gastos</h2>
        {gastos.length === 0 ? (
          <p className="text-tinta-suave">
            Todavía no hay gastos. Cargá el primero y Convive lo reparte solo.
          </p>
        ) : lista.pendientes.length === 0 ? (
          <p className="text-tinta-suave">No queda nada pendiente: están todos saldados.</p>
        ) : (
          <ul className="flex flex-col gap-3">
            {lista.pendientes.map((g) => (
              <ItemGasto key={g.id} estado={estado} gasto={g} yo={yo} nombres={nombres} />
            ))}
          </ul>
        )}
      </section>

      <Saldados estado={estado} grupo={grupo} yo={yo} nombres={nombres} />

      <SalirOBorrar estado={estado} grupo={grupo} />
    </Pantalla>
  );
}

function BloqueSaldo({
  estado,
  yo,
  integrantes,
  gastos,
  nombres,
  grupo,
}: {
  estado: Estado;
  yo: string;
  integrantes: Integrante[];
  gastos: GastoGuardado[];
  nombres: Record<string, string>;
  grupo: Grupo;
}) {
  // Los pagos confirmados («Sí, me llegó») ya descuentan; los avisados todavía no.
  const cuentas = cuentasConCadaUno(yo, gastos, pagosConfirmados(estado, grupo.id));
  const total = Object.values(cuentas).reduce((s, v) => s + v, 0);
  const personas = Object.keys(cuentas);
  const enCero = situacionEnCero(estado, grupo.id, yo);
  const seCompensa = total === 0 && enCero.tengoPendientes;

  let titulo: string;
  if (gastos.length === 0) titulo = "Todavía no hay cuentas";
  else if (personas.length === 1 && total > 0) titulo = `${nombres[personas[0]]} te tiene que pasar`;
  else if (personas.length === 1 && total < 0) titulo = `Le tenés que pasar a ${nombres[personas[0]]}`;
  else if (total > 0) titulo = "En total te tienen que pasar";
  else if (total < 0) titulo = "En total tenés que pasar";
  else titulo = enCero.texto;

  // En pareja con todos los ingresos cargados, mostramos cuánto pone cada uno (lo calcula la base).
  const conPorcentaje = integrantes.every((i) => i.porcentaje !== null);
  const pct =
    grupo.tipo === "pareja" && integrantes.length >= 2 && conPorcentaje
      ? Object.fromEntries(integrantes.map((i) => [i.id, i.porcentaje ?? 0]))
      : null;

  return (
    <section className="rounded-3xl bg-vino p-6 text-sobre-vino" aria-label="Saldo">
      {seCompensa ? (
        // Un «$ 0» grande haría pensar que no queda nada por hacer.
        <>
          <p className="font-titulo text-3xl font-semibold">{titulo}</p>
          <p className="mt-2">
            Lo que te toca pasar y lo que te tienen que pasar es lo mismo, pero cada gasto se salda por su lado.
          </p>
        </>
      ) : (
        <>
          <p>{titulo}</p>
          {gastos.length > 0 && <MontoGrande texto={formatearPesos(Math.abs(total))} />}
        </>
      )}
      {personas.length > 1 && (
        <ul className="mt-4 flex flex-col gap-1 text-sm">
          {personas.map((id) => (
            <li key={id}>
              {cuentas[id] > 0
                ? `${nombres[id]} te tiene que pasar ${formatearPesos(cuentas[id])}`
                : `Le tenés que pasar ${formatearPesos(-cuentas[id])} a ${nombres[id]}`}
            </li>
          ))}
        </ul>
      )}
      {pct && (
        <p className="mt-3 text-sm opacity-80">
          {integrantes
            .map((i) => `${nombres[i.id] === "Vos" ? "Vos ponés" : `${nombres[i.id]}`} el ${Math.round(pct[i.id])} %`)
            .join(" · ")}
        </p>
      )}
    </section>
  );
}

function Integrantes({ grupo, yo }: { grupo: Grupo; yo: string }) {
  return (
    <Tarjeta className="flex flex-col gap-4">
      <h2 className="font-titulo text-xl font-semibold">{grupo.tipo === "pareja" ? "Ustedes" : "Integrantes"}</h2>
      <ul className="flex flex-wrap gap-2">
        {grupo.integrantes.map((i) => (
          <li key={i.id} className="rounded-full bg-rubor px-3 py-1.5 font-semibold">
            {i.id === yo ? `${i.nombre} (vos)` : i.nombre}
            {i.id === grupo.anfitrion && grupo.integrantes.length > 1 && (
              <span className="font-normal text-tinta-suave"> · administra</span>
            )}
          </li>
        ))}
      </ul>
      <Invitar grupo={grupo} />
    </Tarjeta>
  );
}

/**
 * Se suma gente compartiendo el link (o el código) del grupo. Si ya son dos o más queda plegado,
 * para que los gastos estén más a mano.
 */
function Invitar({ grupo }: { grupo: Grupo }) {
  const [aviso, setAviso] = useState("");
  const [abierto, setAbierto] = useState(false);
  const soloYo = grupo.integrantes.length === 1;
  const aQuienes = grupo.tipo === "pareja" ? "a tu pareja, mandale" : "a los demás, mandales";

  async function copiar(texto: string, listo: string) {
    try {
      await navigator.clipboard.writeText(texto);
      setAviso(listo);
      marcarQueCompartio();
    } catch {
      setAviso(`No pudimos copiarlo. El código es ${grupo.codigo}.`);
    }
  }

  async function compartir() {
    const url = `${window.location.origin}${rutaDeInvitacion(grupo.codigo)}`;
    // En el celular abre el menú para mandarlo por WhatsApp, mail, etc.
    if (navigator.share) {
      try {
        await navigator.share({ title: "Convive", text: `Sumate a «${grupo.nombre}» en Convive.`, url });
        marcarQueCompartio();
        return;
      } catch (e) {
        if (e instanceof DOMException && e.name === "AbortError") return; // cerró el menú
      }
    }
    await copiar(url, "Copiamos el link. Pegalo en el chat.");
  }

  if (!soloYo && !abierto) {
    return (
      <Boton variante="suave" aria-expanded={false} onClick={() => setAbierto(true)} className="self-start px-0!">
        + Sumar a alguien más
      </Boton>
    );
  }

  return (
    <div id="invitar" className="flex scroll-mt-4 flex-col gap-3 border-t border-borde pt-4">
      <p className="text-sm text-tinta-suave">
        {soloYo
          ? `Ya podés cargar gastos. Para sumar ${aQuienes} el link o el código del grupo:`
          : "Para sumar a alguien más, mandale el link o el código del grupo:"}
      </p>
      <p className="font-titulo text-3xl font-semibold" aria-label={`Código: ${grupo.codigo.split("").join(" ")}`}>
        {grupo.codigo}
      </p>
      <div className="flex flex-col gap-2">
        <Boton onClick={compartir}>Compartir link</Boton>
        <Boton variante="secundario" onClick={() => copiar(grupo.codigo, "Copiamos el código.")}>
          Copiar código
        </Boton>
      </div>
      <p role="status" className="text-sm font-semibold empty:hidden">
        {aviso}
      </p>
      <p className="text-sm text-tinta-suave">
        Quien se une ve los gastos del grupo. Mandáselo solo a quienes comparten los gastos con vos.
      </p>
      {!soloYo && (
        <Boton
          variante="suave"
          aria-expanded={true}
          onClick={() => {
            setAbierto(false);
            setAviso("");
          }}
          className="self-start px-0!"
        >
          Listo, cerrar
        </Boton>
      )}
    </div>
  );
}

/**
 * Gastos ya saldados. Gratis ve los últimos 10 (el servidor no manda los demás); con Premium
 * puede abrir el historial completo. Los que no se muestran no se borran.
 */
function Saldados({
  estado,
  grupo,
  yo,
  nombres,
}: {
  estado: Estado;
  grupo: Grupo;
  yo: string;
  nombres: Record<string, string>;
}) {
  const [verTodos, setVerTodos] = useState(false);
  const premium = puedeVerHistorialCompleto(estado);
  const lista = listaDeGastos(estado, grupo.id, premium && verTodos ? Infinity : SALDADOS_A_MOSTRAR);
  const saldados = lista.saldados;
  const saldadosSinMostrar = premium ? lista.saldadosSinMostrar : grupo.saldadosOcultos;
  if (saldados.length === 0) return null;

  return (
    <section className="flex flex-col gap-3">
      <h2 className="font-titulo text-xl font-semibold">Ya saldados</h2>
      <ul className="flex flex-col gap-3">
        {saldados.map((g) => (
          <ItemGasto key={g.id} estado={estado} gasto={g} yo={yo} nombres={nombres} saldado />
        ))}
      </ul>
      {premium && saldadosSinMostrar > 0 && (
        <Boton variante="secundario" onClick={() => setVerTodos(true)}>
          Ver todos ({saldadosSinMostrar} más)
        </Boton>
      )}
      {premium && verTodos && saldados.length > SALDADOS_A_MOSTRAR && (
        <Boton variante="suave" onClick={() => setVerTodos(false)}>
          Ver solo los últimos {SALDADOS_A_MOSTRAR}
        </Boton>
      )}
      {!premium && saldadosSinMostrar > 0 && (
        <p className="text-center text-sm text-tinta-suave">
          Se muestran los últimos {SALDADOS_A_MOSTRAR}.{" "}
          <Link href="/perfil#premium" className="font-semibold text-frambuesa">
            Con Premium ves todo el historial ›
          </Link>
        </p>
      )}
    </section>
  );
}

function ItemGasto({
  estado,
  gasto,
  yo,
  nombres,
  saldado = false,
}: {
  estado: Estado;
  gasto: GastoGuardado;
  yo: string;
  nombres: Record<string, string>;
  /** El gasto ya se pagó completo: se muestra apagado y con el monto tachado. */
  saldado?: boolean;
}) {
  const fecha = formatearFecha(gasto.fecha, "short");
  const quienPago = gasto.pagadoPor === yo ? "Pagaste vos" : `Pagó ${nombres[gasto.pagadoPor] ?? "alguien"}`;
  const situacion: SituacionGasto = saldado ? { tipo: "saldado" } : situacionPara(estado, gasto, yo);

  let etiqueta: { texto: string; destacada: boolean };
  switch (situacion.tipo) {
    case "saldado":
      etiqueta = { texto: "✓ Saldado", destacada: false };
      break;
    case "me_tienen_que_pasar":
      etiqueta =
        situacion.avisados > 0
          ? { texto: "Te avisaron que te pagaron: confirmalo", destacada: true }
          : { texto: `Falta que te pasen ${formatearPesos(situacion.montoCentavos)}`, destacada: true };
      break;
    case "tengo_que_pasar":
      etiqueta = situacion.avisado
        ? { texto: "Avisaste que pagaste", destacada: false }
        : { texto: `Te toca pasar ${formatearPesos(situacion.montoCentavos)}`, destacada: true };
      break;
    default:
      etiqueta = { texto: "Pendiente entre otros", destacada: false };
  }

  return (
    <li>
      <Link
        href={`/grupos/${gasto.grupoId}/gastos/${gasto.id}`}
        className={`block rounded-3xl border p-4 transition hover:border-frambuesa ${
          saldado ? "border-borde/60 bg-superficie/40" : "border-borde bg-superficie"
        }`}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className={`truncate font-bold ${saldado ? "text-tinta-suave" : ""}`}>{gasto.descripcion}</p>
            <p className="text-sm text-tinta-suave">
              {gasto.categoria} · {fecha} · {quienPago}
            </p>
          </div>
          <p
            className={`font-titulo text-xl font-semibold whitespace-nowrap ${
              saldado ? "text-tinta-suave line-through decoration-2" : ""
            }`}
          >
            {saldado && <span className="sr-only">Saldado: </span>}
            {formatearPesos(gasto.montoCentavos)}
          </p>
        </div>
        <p className={`mt-2 text-sm font-semibold ${etiqueta.destacada ? "text-frambuesa" : "text-tinta-suave"}`}>
          {etiqueta.texto}
        </p>
      </Link>
    </li>
  );
}

/**
 * Salir del grupo (solo sin nada pendiente) y, para quien lo administra, borrarlo.
 * Las dos cosas las vuelve a revisar la base.
 */
function SalirOBorrar({ estado, grupo }: { estado: Estado; grupo: Grupo }) {
  const router = useRouter();
  const [error, setError] = useState("");
  const [pregunta, setPregunta] = useState<Pregunta | null>(null);
  const [guardando, empezar] = useTransition();
  const anfitrion = soyAnfitrion(estado, grupo);
  const soloYo = grupo.integrantes.length === 1;
  const libre = puedeSalir(estado, grupo);

  function hacer(accion: () => Promise<Resultado>) {
    empezar(async () => {
      const r = await intentar(accion);
      if (r.ok) router.replace("/inicio");
      else setError(r.error);
    });
  }

  const salir = () =>
    setPregunta({
      titulo: `¿Salir de «${grupo.nombre}»?`,
      texto: anfitrion
        ? "Lo pasa a administrar quien está hace más tiempo."
        : "Para volver, te tienen que mandar el código de nuevo.",
      aceptar: "Salir",
      alAceptar: () => hacer(() => salirDeGrupo(grupo.id)),
    });
  const borrar = () =>
    setPregunta({
      titulo: soloYo ? `¿Borrar «${grupo.nombre}»?` : `¿Borrar «${grupo.nombre}» para todos?`,
      texto: "Se borran también todos sus gastos y no se puede deshacer.",
      aceptar: "Borrar",
      alAceptar: () => hacer(() => borrarGrupo(grupo.id)),
    });

  return (
    <section className="mt-4 flex flex-col items-center gap-2 border-t border-borde pt-6">
      <MensajeError>{error}</MensajeError>
      {!soloYo &&
        (libre ? (
          <Boton variante="suave" onClick={salir} disabled={guardando} className="text-tinta-suave">
            Salir del grupo
          </Boton>
        ) : (
          <p className="text-center text-sm text-tinta-suave">
            Para salir del grupo, primero tienen que quedar saldados los gastos en los que estás.
          </p>
        ))}
      {anfitrion && (
        <Boton variante="suave" onClick={borrar} disabled={guardando} className="text-tinta-suave">
          Borrar el grupo
        </Boton>
      )}
      <Confirmar pregunta={pregunta} alCerrar={() => setPregunta(null)} />
    </section>
  );
}
