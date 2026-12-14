/**
 * Modelo de datos del front y sus operaciones.
 *
 * Son funciones puras: reciben el estado y devuelven uno nuevo (o tiran un Error con un
 * mensaje listo para mostrar). Hoy el estado vive en el navegador (ver almacen.ts); cuando
 * pasemos al back, estas reglas se mueven al servidor y las pantallas no cambian.
 */
import {
  modoPorDefecto,
  pesosDelModo,
  repartir,
  validarMiembros,
  type Gasto,
  type MiembroId,
  type ModoReparto,
  type TipoEspacio,
} from "../reparto.ts";

export type Plan = "gratis" | "premium";

/** Con qué entró. Simulado hasta que haya back: no se conecta con Google ni manda mails. */
export type MetodoIngreso = "google" | "mail";

export interface Usuario {
  id: string;
  nombre: string;
  /** Ingreso mensual en centavos. Null si prefirió no cargarlo todavía. */
  ingresoCentavos: number | null;
  /** Alias o CVU para que le transfieran. */
  alias: string;
  /** Premium es una compra única: una vez que se compra, queda. */
  plan: Plan;
  ingresoCon: MetodoIngreso;
  /** Mail con el que entra (solo si entró con mail; con Google lo va a dar Google). */
  email: string | null;
  /** Se marca al terminar el tutorial, para mostrarlo una sola vez. */
  tutorialVisto: boolean;
  creadoEn: string;
}

/**
 * Integrante de un grupo. Si es la persona usuaria, `usuarioId` está y sus datos salen
 * del perfil (así, si cambia el perfil, se actualiza en todos sus grupos). Si fue
 * agregado a mano, los datos están acá.
 */
export interface Integrante {
  id: MiembroId;
  usuarioId?: string;
  nombre: string;
  ingresoCentavos: number | null;
  alias: string;
}

export interface Grupo {
  id: string;
  nombre: string;
  tipo: TipoEspacio;
  integrantes: Integrante[];
  /** Código para invitar (todavía no funciona sin back). */
  codigo: string;
  creadoEn: string;
}

export type TipoReparto = ModoReparto["tipo"];

export interface GastoGuardado extends Gasto {
  grupoId: string;
  descripcion: string;
  categoria: string;
  modo: TipoReparto;
  fecha: string;
  cargadoPor: MiembroId;
}

/**
 * Pago de la parte de un gasto. Se salda gasto por gasto: quien debe avisa «Ya te pagué»
 * (avisado) y quien recibe confirma «Sí, me llegó» (confirmado). Sin registro = pendiente.
 */
export type EstadoPago = "avisado" | "confirmado";

export interface PagoDeParte {
  id: string;
  grupoId: string;
  gastoId: string;
  de: MiembroId;
  para: MiembroId;
  montoCentavos: number;
  estado: EstadoPago;
  avisadoEn: string | null;
  confirmadoEn: string | null;
}

/** Avisos de la campanita. Cuando haya back, estos mismos se mandan al celular. */
export type TipoAviso = "pago_avisado" | "pago_confirmado" | "pago_rechazado";

export interface Aviso {
  id: string;
  /** Integrante que lo recibe. */
  para: MiembroId;
  /** Integrante que lo generó. */
  de: MiembroId;
  grupoId: string;
  gastoId: string;
  tipo: TipoAviso;
  montoCentavos: number;
  creadoEn: string;
  leido: boolean;
}

export interface Estado {
  version: 1;
  usuario: Usuario | null;
  /** Si la cuenta de este dispositivo tiene la sesión abierta. */
  sesionAbierta: boolean;
  grupos: Grupo[];
  gastos: GastoGuardado[];
  pagos: PagoDeParte[];
  avisos: Aviso[];
}

export const ESTADO_INICIAL: Estado = {
  version: 1,
  usuario: null,
  sesionAbierta: false,
  grupos: [],
  gastos: [],
  pagos: [],
  avisos: [],
};

/** Completa lo que falte en un estado guardado por una versión anterior del front. */
export function normalizar(e: Partial<Estado>): Estado {
  const usuario = e.usuario
    ? { ...e.usuario, ingresoCon: e.usuario.ingresoCon ?? "google", email: e.usuario.email ?? null }
    : null;
  return {
    ...ESTADO_INICIAL,
    ...e,
    usuario,
    // Las cuentas creadas antes de que existiera la sesión quedan con la sesión abierta.
    sesionAbierta: e.sesionAbierta ?? Boolean(usuario),
    pagos: e.pagos ?? [],
    avisos: e.avisos ?? [],
  };
}

/** Hay cuenta y la sesión está abierta. */
export function haySesion(estado: Estado): boolean {
  return Boolean(estado.usuario) && estado.sesionAbierta;
}

export const LIMITE_GRUPOS: Record<Plan, number> = { gratis: 1, premium: Infinity };

export const TEXTO_REPARTO: Record<ModoReparto["tipo"], string> = {
  proporcional: "según ingresos",
  igualitario: "partes iguales",
  manual: "a mano",
};

export const CATEGORIAS = ["Alquiler", "Servicios", "Súper", "Casa", "Salidas", "Otros"] as const;

/** Lo que depende del navegador (ids, fecha) entra por acá para poder testear. */
export interface Entorno {
  nuevoId: () => string;
  ahora: () => string;
  nuevoCodigo: () => string;
}

// ---------------------------------------------------------------------------
// Lecturas
// ---------------------------------------------------------------------------

/** Datos efectivos de un integrante: los del perfil si es la persona usuaria. */
export function datosDe(estado: Estado, i: Integrante): Integrante {
  if (i.usuarioId && estado.usuario && i.usuarioId === estado.usuario.id) {
    const u = estado.usuario;
    return { ...i, nombre: u.nombre, ingresoCentavos: u.ingresoCentavos, alias: u.alias };
  }
  return i;
}

export function integrantesDe(estado: Estado, grupo: Grupo): Integrante[] {
  return grupo.integrantes.map((i) => datosDe(estado, i));
}

/** El id de integrante que corresponde a la persona usuaria en un grupo. */
export function miIdEn(estado: Estado, grupo: Grupo): MiembroId | null {
  const yo = grupo.integrantes.find((i) => i.usuarioId && i.usuarioId === estado.usuario?.id);
  return yo?.id ?? null;
}

export function gastosDe(estado: Estado, grupoId: string): GastoGuardado[] {
  return estado.gastos
    .filter((g) => g.grupoId === grupoId)
    .sort((a, b) => b.fecha.localeCompare(a.fecha));
}

export function puedeCrearGrupo(estado: Estado): boolean {
  if (!estado.usuario) return false;
  return estado.grupos.length < LIMITE_GRUPOS[estado.usuario.plan];
}

/** Por qué no se puede repartir según ingresos en este grupo (o null si se puede). */
export function faltaParaProporcional(estado: Estado, grupo: Grupo): string | null {
  const sinIngreso = integrantesDe(estado, grupo).filter((i) => !i.ingresoCentavos);
  if (sinIngreso.length === 0) return null;
  const nombres = sinIngreso.map((i) => i.nombre).join(", ");
  return `Para repartir según ingresos falta el ingreso de ${nombres}.`;
}

/** Forma de repartir que se propone al cargar un gasto en este grupo. */
export function repartoSugerido(estado: Estado, grupo: Grupo): TipoReparto {
  const ints = integrantesDe(estado, grupo);
  const ingresos = Object.fromEntries(ints.map((i) => [i.id, i.ingresoCentavos ?? 0]));
  return modoPorDefecto(
    grupo.tipo,
    ints.map((i) => i.id),
    ingresos,
  ).tipo;
}

/** Calcula las partes de un gasto. `porcentajes` solo se usa en modo manual. */
export function calcularPartes(
  estado: Estado,
  grupo: Grupo,
  montoCentavos: number,
  modo: TipoReparto,
  porcentajes: Record<MiembroId, number> = {},
): Record<MiembroId, number> {
  const ints = integrantesDe(estado, grupo);
  let reparto: ModoReparto;
  if (modo === "proporcional") {
    const falta = faltaParaProporcional(estado, grupo);
    if (falta) throw new Error(falta);
    reparto = {
      tipo: "proporcional",
      ingresos: Object.fromEntries(ints.map((i) => [i.id, i.ingresoCentavos ?? 0])),
    };
  } else if (modo === "igualitario") {
    reparto = { tipo: "igualitario", miembros: ints.map((i) => i.id) };
  } else {
    const suma = ints.reduce((s, i) => s + (porcentajes[i.id] ?? 0), 0);
    if (Math.round(suma * 100) !== 100 * 100) {
      throw new Error(`Los porcentajes tienen que sumar 100 % (ahora suman ${suma} %).`);
    }
    reparto = {
      tipo: "manual",
      porcentajes: Object.fromEntries(ints.map((i) => [i.id, porcentajes[i.id] ?? 0])),
    };
  }
  return repartir(montoCentavos, pesosDelModo(reparto));
}

// ---------------------------------------------------------------------------
// Operaciones
// ---------------------------------------------------------------------------

const limpiar = (s: string) => s.trim().replace(/\s+/g, " ");

function exigir(condicion: unknown, mensaje: string): asserts condicion {
  if (!condicion) throw new Error(mensaje);
}

export interface DatosPerfil {
  nombre: string;
  ingresoCentavos: number | null;
  alias: string;
}

function validarPerfil(d: DatosPerfil): DatosPerfil {
  const nombre = limpiar(d.nombre);
  exigir(nombre.length > 0, "Contanos cómo te llamás.");
  exigir(nombre.length <= 40, "El nombre es muy largo.");
  exigir(
    d.ingresoCentavos === null || (Number.isSafeInteger(d.ingresoCentavos) && d.ingresoCentavos > 0),
    "El ingreso tiene que ser un monto mayor a cero.",
  );
  return { nombre, ingresoCentavos: d.ingresoCentavos, alias: limpiar(d.alias) };
}

export interface DatosIngreso {
  ingresoCon: MetodoIngreso;
  email: string | null;
}

/** Valida y limpia con qué entra (el mail, si eligió mail). Tira un Error si no sirve. */
export function validarIngreso(d: DatosIngreso): DatosIngreso {
  if (d.ingresoCon === "google") return { ingresoCon: "google", email: null };
  const email = limpiar(d.email ?? "").toLowerCase();
  exigir(email.length > 0, "Escribí tu mail.");
  exigir(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email), "Ese mail no parece completo. Fijate que tenga @ y un punto.");
  return { ingresoCon: "mail", email };
}

/** Cuenta simulada: se crea con el perfil completo, una sola vez, y queda con la sesión abierta. */
export function crearCuenta(
  estado: Estado,
  datos: DatosPerfil & DatosIngreso,
  entorno: Entorno,
): Estado {
  exigir(!estado.usuario, "Ya hay una cuenta en este dispositivo.");
  const perfil = validarPerfil(datos);
  const ingreso = validarIngreso(datos);
  return {
    ...estado,
    sesionAbierta: true,
    usuario: {
      id: entorno.nuevoId(),
      ...perfil,
      ...ingreso,
      plan: "gratis",
      tutorialVisto: false,
      creadoEn: entorno.ahora(),
    },
  };
}

/** Vuelve a entrar a la cuenta de este dispositivo, con el mismo método con el que se creó. */
export function iniciarSesion(estado: Estado, datos: DatosIngreso): Estado {
  const u = estado.usuario;
  exigir(u, "No hay ninguna cuenta en este dispositivo. Empezá creando una.");
  const ingreso = validarIngreso(datos);
  exigir(
    ingreso.ingresoCon === u.ingresoCon,
    u.ingresoCon === "google" ? "Esta cuenta se creó con Google. Entrá con Google." : "Esta cuenta se creó con mail. Entrá con tu mail.",
  );
  exigir(ingreso.email === u.email, "No hay una cuenta con ese mail en este dispositivo.");
  return { ...estado, sesionAbierta: true };
}

/** Cierra la sesión. Los datos quedan guardados para cuando vuelva a entrar. */
export function cerrarSesion(estado: Estado): Estado {
  return { ...estado, sesionAbierta: false };
}

/**
 * Compra de Premium. Es una compra única: no hay vuelta a gratis.
 * Todavía no cobra: el pago llega con el back.
 */
export function comprarPremium(estado: Estado): Estado {
  exigir(estado.usuario, "Primero creá tu cuenta.");
  exigir(estado.usuario.plan !== "premium", "Ya tenés Premium.");
  return { ...estado, usuario: { ...estado.usuario, plan: "premium" } };
}

/** El tutorial se muestra una sola vez, al crear la cuenta; después se puede volver a ver desde el perfil. */
export function marcarTutorialVisto(estado: Estado): Estado {
  exigir(estado.usuario, "Primero creá tu cuenta.");
  return { ...estado, usuario: { ...estado.usuario, tutorialVisto: true } };
}

/** Con Premium se ve el historial completo de gastos saldados; gratis, los últimos 10. */
export function puedeVerHistorialCompleto(estado: Estado): boolean {
  return estado.usuario?.plan === "premium";
}

export function actualizarPerfil(estado: Estado, datos: DatosPerfil): Estado {
  exigir(estado.usuario, "Primero creá tu cuenta.");
  return { ...estado, usuario: { ...estado.usuario, ...validarPerfil(datos) } };
}

export function crearGrupo(
  estado: Estado,
  datos: { nombre: string; tipo: TipoEspacio },
  entorno: Entorno,
): { estado: Estado; grupo: Grupo } {
  const u = estado.usuario;
  exigir(u, "Primero creá tu cuenta.");
  exigir(
    puedeCrearGrupo(estado),
    "En el plan gratis tenés un grupo. Con Premium podés tener todos los que quieras.",
  );
  const nombre = limpiar(datos.nombre);
  exigir(nombre.length > 0, "Ponele un nombre al grupo.");
  exigir(nombre.length <= 40, "El nombre del grupo es muy largo.");
  const grupo: Grupo = {
    id: entorno.nuevoId(),
    nombre,
    tipo: datos.tipo,
    integrantes: [
      { id: entorno.nuevoId(), usuarioId: u.id, nombre: u.nombre, ingresoCentavos: null, alias: "" },
    ],
    codigo: entorno.nuevoCodigo(),
    creadoEn: entorno.ahora(),
  };
  return { estado: { ...estado, grupos: [...estado.grupos, grupo] }, grupo };
}

/** Integrante agregado a mano (para probar sin back). */
export function agregarIntegrante(
  estado: Estado,
  grupoId: string,
  datos: { nombre: string; ingresoCentavos: number | null; alias: string },
  entorno: Entorno,
): Estado {
  const grupo = estado.grupos.find((g) => g.id === grupoId);
  exigir(grupo, "No encontramos el grupo.");
  const nombre = limpiar(datos.nombre);
  exigir(nombre.length > 0, "Poné el nombre de quien se suma.");
  exigir(nombre.length <= 40, "El nombre es muy largo.");
  const repetido = integrantesDe(estado, grupo).some(
    (i) => i.nombre.toLocaleLowerCase("es") === nombre.toLocaleLowerCase("es"),
  );
  exigir(!repetido, `Ya hay alguien que se llama ${nombre} en el grupo.`);
  exigir(
    datos.ingresoCentavos === null ||
      (Number.isSafeInteger(datos.ingresoCentavos) && datos.ingresoCentavos > 0),
    "El ingreso tiene que ser un monto mayor a cero.",
  );
  const nuevo: Integrante = {
    id: entorno.nuevoId(),
    nombre,
    ingresoCentavos: datos.ingresoCentavos,
    alias: limpiar(datos.alias),
  };
  const ids = [...grupo.integrantes, nuevo].map((i) => i.id);
  validarMiembros(grupo.tipo, ids);
  return {
    ...estado,
    grupos: estado.grupos.map((g) =>
      g.id === grupoId ? { ...g, integrantes: [...g.integrantes, nuevo] } : g,
    ),
  };
}

export interface DatosGasto {
  descripcion: string;
  categoria: string;
  montoCentavos: number;
  pagadoPor: MiembroId;
  modo: TipoReparto;
  porcentajes?: Record<MiembroId, number>;
}

export function cargarGasto(
  estado: Estado,
  grupoId: string,
  datos: DatosGasto,
  entorno: Entorno,
): Estado {
  const grupo = estado.grupos.find((g) => g.id === grupoId);
  exigir(grupo, "No encontramos el grupo.");
  const yo = miIdEn(estado, grupo);
  exigir(yo, "No sos parte de este grupo.");
  const descripcion = limpiar(datos.descripcion);
  exigir(descripcion.length > 0, "Contá en qué fue el gasto.");
  exigir(descripcion.length <= 60, "La descripción es muy larga.");
  exigir(
    Number.isSafeInteger(datos.montoCentavos) && datos.montoCentavos > 0,
    "El monto tiene que ser mayor a cero.",
  );
  exigir(
    grupo.integrantes.some((i) => i.id === datos.pagadoPor),
    "Quien pagó tiene que ser del grupo.",
  );
  const gasto: GastoGuardado = {
    id: entorno.nuevoId(),
    grupoId,
    descripcion,
    categoria: datos.categoria || "Otros",
    montoCentavos: datos.montoCentavos,
    pagadoPor: datos.pagadoPor,
    partes: calcularPartes(estado, grupo, datos.montoCentavos, datos.modo, datos.porcentajes),
    modo: datos.modo,
    fecha: entorno.ahora(),
    cargadoPor: yo,
  };
  return { ...estado, gastos: [...estado.gastos, gasto] };
}

export function borrarGasto(estado: Estado, gastoId: string): Estado {
  exigir(estado.gastos.some((g) => g.id === gastoId), "Ese gasto ya no está.");
  exigir(
    !estado.pagos.some((p) => p.gastoId === gastoId),
    "Este gasto ya tiene pagos avisados o confirmados, así que no se puede borrar.",
  );
  return {
    ...estado,
    gastos: estado.gastos.filter((g) => g.id !== gastoId),
    avisos: estado.avisos.filter((a) => a.gastoId !== gastoId),
  };
}

// ---------------------------------------------------------------------------
// Saldar por gasto
// ---------------------------------------------------------------------------

export type EstadoParte = "pendiente" | EstadoPago;

export function pagoDe(estado: Estado, gastoId: string, de: MiembroId): PagoDeParte | undefined {
  return estado.pagos.find((p) => p.gastoId === gastoId && p.de === de);
}

export function estadoDeParte(estado: Estado, gastoId: string, de: MiembroId): EstadoParte {
  return pagoDe(estado, gastoId, de)?.estado ?? "pendiente";
}

/** Partes que alguien le tiene que pasar a quien pagó el gasto (sin contar la de quien pagó). */
export function partesAPasar(gasto: GastoGuardado): { de: MiembroId; montoCentavos: number }[] {
  return Object.entries(gasto.partes)
    .filter(([id, monto]) => id !== gasto.pagadoPor && monto > 0)
    .map(([de, montoCentavos]) => ({ de, montoCentavos }));
}

export function gastoSaldado(estado: Estado, gasto: GastoGuardado): boolean {
  return partesAPasar(gasto).every((p) => estadoDeParte(estado, gasto.id, p.de) === "confirmado");
}

/** Cuántos gastos saldados se muestran en la lista del grupo. */
export const SALDADOS_A_MOSTRAR = 10;

/** Cuándo quedó saldado un gasto: la última confirmación (o la fecha del gasto si no había nada que pasar). */
function saldadoEn(estado: Estado, gasto: GastoGuardado): string {
  return estado.pagos
    .filter((p) => p.gastoId === gasto.id && p.estado === "confirmado" && p.confirmadoEn)
    .reduce((ultima, p) => (p.confirmadoEn! > ultima ? p.confirmadoEn! : ultima), gasto.fecha);
}

/**
 * Gastos del grupo separados para la lista: los pendientes (todos, del más nuevo al más viejo)
 * y los saldados (los últimos `limite`, del que se saldó más recién al más viejo).
 * Los saldados que no entran no se borran: siguen contando para el saldo y el historial.
 */
export function listaDeGastos(estado: Estado, grupoId: string, limite = SALDADOS_A_MOSTRAR) {
  const pendientes: GastoGuardado[] = [];
  const saldados: GastoGuardado[] = [];
  for (const g of gastosDe(estado, grupoId)) (gastoSaldado(estado, g) ? saldados : pendientes).push(g);
  saldados.sort((a, b) => saldadoEn(estado, b).localeCompare(saldadoEn(estado, a)));
  return {
    pendientes,
    saldados: saldados.slice(0, limite),
    saldadosSinMostrar: Math.max(0, saldados.length - limite),
  };
}

/** Pagos confirmados del grupo, en el formato que usa el cálculo de saldos. */
export function pagosConfirmados(estado: Estado, grupoId: string) {
  return estado.pagos
    .filter((p) => p.grupoId === grupoId && p.estado === "confirmado")
    .map((p) => ({ de: p.de, para: p.para, montoCentavos: p.montoCentavos }));
}

function buscarGasto(estado: Estado, gastoId: string) {
  const gasto = estado.gastos.find((g) => g.id === gastoId);
  exigir(gasto, "Ese gasto ya no está.");
  const grupo = estado.grupos.find((g) => g.id === gasto.grupoId);
  exigir(grupo, "No encontramos el grupo.");
  return { gasto, grupo };
}

function nuevoAviso(
  entorno: Entorno,
  datos: Omit<Aviso, "id" | "creadoEn" | "leido">,
): Aviso {
  return { ...datos, id: entorno.nuevoId(), creadoEn: entorno.ahora(), leido: false };
}

/** Marca como leídos los avisos de pago pendientes de confirmar para esa parte. */
function cerrarAvisosDe(avisos: Aviso[], gastoId: string, de: MiembroId): Aviso[] {
  return avisos.map((a) =>
    a.gastoId === gastoId && a.de === de && a.tipo === "pago_avisado" ? { ...a, leido: true } : a,
  );
}

/** «Ya te pagué»: quien debe avisa que transfirió su parte. Le llega un aviso a quien pagó. */
export function avisarPago(estado: Estado, gastoId: string, actor: MiembroId, entorno: Entorno): Estado {
  const { gasto, grupo } = buscarGasto(estado, gastoId);
  exigir(grupo.integrantes.some((i) => i.id === actor), "No sos parte de este grupo.");
  exigir(actor !== gasto.pagadoPor, "Este gasto lo pagaste vos.");
  const monto = gasto.partes[actor] ?? 0;
  exigir(monto > 0, "En este gasto no tenés una parte para pasar.");
  const previo = pagoDe(estado, gastoId, actor);
  exigir(!previo, previo?.estado === "confirmado" ? "Esa parte ya está saldada." : "Ya avisaste que pagaste.");

  const pago: PagoDeParte = {
    id: entorno.nuevoId(),
    grupoId: grupo.id,
    gastoId,
    de: actor,
    para: gasto.pagadoPor,
    montoCentavos: monto,
    estado: "avisado",
    avisadoEn: entorno.ahora(),
    confirmadoEn: null,
  };
  const aviso = nuevoAviso(entorno, {
    para: gasto.pagadoPor,
    de: actor,
    grupoId: grupo.id,
    gastoId,
    tipo: "pago_avisado",
    montoCentavos: monto,
  });
  return { ...estado, pagos: [...estado.pagos, pago], avisos: [...estado.avisos, aviso] };
}

/**
 * «Sí, me llegó»: quien pagó el gasto confirma que recibió la parte de `de`.
 * También sirve sin aviso previo (por ejemplo, si le pagaron en efectivo).
 */
export function confirmarPago(
  estado: Estado,
  gastoId: string,
  de: MiembroId,
  actor: MiembroId,
  entorno: Entorno,
): Estado {
  const { gasto, grupo } = buscarGasto(estado, gastoId);
  exigir(actor === gasto.pagadoPor, "Solo quien pagó el gasto puede confirmar que le llegó.");
  exigir(de !== actor, "No podés pagarte a vos.");
  const monto = gasto.partes[de] ?? 0;
  exigir(monto > 0, "Esa persona no tiene una parte en este gasto.");
  const previo = pagoDe(estado, gastoId, de);
  exigir(previo?.estado !== "confirmado", "Esa parte ya está saldada.");

  const ahora = entorno.ahora();
  const confirmado: PagoDeParte = previo
    ? { ...previo, estado: "confirmado", confirmadoEn: ahora }
    : {
        id: entorno.nuevoId(),
        grupoId: grupo.id,
        gastoId,
        de,
        para: actor,
        montoCentavos: monto,
        estado: "confirmado",
        avisadoEn: null,
        confirmadoEn: ahora,
      };
  const aviso = nuevoAviso(entorno, {
    para: de,
    de: actor,
    grupoId: grupo.id,
    gastoId,
    tipo: "pago_confirmado",
    montoCentavos: monto,
  });
  return {
    ...estado,
    pagos: previo
      ? estado.pagos.map((p) => (p.id === previo.id ? confirmado : p))
      : [...estado.pagos, confirmado],
    avisos: [...cerrarAvisosDe(estado.avisos, gastoId, de), aviso],
  };
}

/** «Todavía no me llegó»: quien pagó el gasto rechaza el aviso; la parte vuelve a pendiente. */
export function rechazarPago(
  estado: Estado,
  gastoId: string,
  de: MiembroId,
  actor: MiembroId,
  entorno: Entorno,
): Estado {
  const { gasto, grupo } = buscarGasto(estado, gastoId);
  exigir(actor === gasto.pagadoPor, "Solo quien pagó el gasto puede responder este aviso.");
  const previo = pagoDe(estado, gastoId, de);
  exigir(previo?.estado === "avisado", "No hay un pago avisado para responder.");
  const aviso = nuevoAviso(entorno, {
    para: de,
    de: actor,
    grupoId: grupo.id,
    gastoId,
    tipo: "pago_rechazado",
    montoCentavos: previo.montoCentavos,
  });
  return {
    ...estado,
    pagos: estado.pagos.filter((p) => p.id !== previo.id),
    avisos: [...cerrarAvisosDe(estado.avisos, gastoId, de), aviso],
  };
}

/** Cómo está un gasto desde mi lado, para mostrarlo en la lista. */
export type SituacionGasto =
  | { tipo: "saldado" }
  | { tipo: "me_tienen_que_pasar"; montoCentavos: number }
  | { tipo: "tengo_que_pasar"; montoCentavos: number; avisado: boolean }
  | { tipo: "entre_otros" };

export function situacionPara(estado: Estado, gasto: GastoGuardado, yo: MiembroId): SituacionGasto {
  if (gastoSaldado(estado, gasto)) return { tipo: "saldado" };
  if (gasto.pagadoPor === yo) {
    const falta = partesAPasar(gasto)
      .filter((p) => estadoDeParte(estado, gasto.id, p.de) !== "confirmado")
      .reduce((s, p) => s + p.montoCentavos, 0);
    return { tipo: "me_tienen_que_pasar", montoCentavos: falta };
  }
  const mia = gasto.partes[yo] ?? 0;
  const estadoMio = estadoDeParte(estado, gasto.id, yo);
  if (mia > 0 && estadoMio !== "confirmado") {
    return { tipo: "tengo_que_pasar", montoCentavos: mia, avisado: estadoMio === "avisado" };
  }
  return { tipo: "entre_otros" };
}

// ---------------------------------------------------------------------------
// Avisos
// ---------------------------------------------------------------------------

/** Ids de integrante de la persona usuaria en todos sus grupos. */
export function misIds(estado: Estado): Set<MiembroId> {
  const ids = new Set<MiembroId>();
  for (const g of estado.grupos) {
    const yo = miIdEn(estado, g);
    if (yo) ids.add(yo);
  }
  return ids;
}

export function misAvisos(estado: Estado): Aviso[] {
  const ids = misIds(estado);
  return estado.avisos
    .filter((a) => ids.has(a.para))
    .sort((a, b) => b.creadoEn.localeCompare(a.creadoEn));
}

export function avisosSinLeer(estado: Estado): number {
  return misAvisos(estado).filter((a) => !a.leido).length;
}

/** Marca como leídos mis avisos, salvo los que todavía esperan que confirme un pago. */
export function marcarAvisosLeidos(estado: Estado): Estado {
  const ids = misIds(estado);
  const esperaRespuesta = (a: Aviso) =>
    a.tipo === "pago_avisado" && estadoDeParte(estado, a.gastoId, a.de) === "avisado";
  if (!estado.avisos.some((a) => ids.has(a.para) && !a.leido && !esperaRespuesta(a))) return estado;
  return {
    ...estado,
    avisos: estado.avisos.map((a) =>
      ids.has(a.para) && !a.leido && !esperaRespuesta(a) ? { ...a, leido: true } : a,
    ),
  };
}
