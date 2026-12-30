/**
 * Modelo de datos de Convive y sus reglas.
 *
 * Todo sale de la base (ver sesion.ts) y se escribe con las acciones del servidor (ver
 * acciones.ts). Acá quedan funciones puras: validan lo que se va a guardar, calculan las
 * partes con reparto.ts y ordenan lo que se muestra. Tiran un Error con un mensaje listo para
 * la pantalla cuando algo no sirve.
 */
import {
  modoPorDefecto,
  pesosDelModo,
  repartir,
  type Gasto,
  type MiembroId,
  type ModoReparto,
  type TipoEspacio,
} from "./reparto.ts";

export type Plan = "gratis" | "premium";

export interface Usuario {
  id: string;
  nombre: string;
  /** Ingreso mensual en centavos. Null si prefirió no cargarlo todavía. */
  ingresoCentavos: number | null;
  /** Alias o CVU para que le transfieran. */
  alias: string;
  /** Premium es una compra única: una vez que se compra, queda. */
  plan: Plan;
  /** Mail de la cuenta con la que entra. Solo lo ve la propia persona. */
  email: string | null;
  /** Ya cargó su primer gasto (o salteó la guía): la guía de primeros pasos no vuelve. */
  tutorialVisto: boolean;
  creadoEn: string;
}

/**
 * Integrante de un grupo: siempre alguien con cuenta. Su id es el de su cuenta.
 * Del ingreso de los demás no se sabe el monto: solo si lo cargaron y cuánto pone cada uno.
 */
export interface Integrante {
  id: MiembroId;
  nombre: string;
  alias: string;
  tieneIngreso: boolean;
  /** Lo que pone según ingresos (0–100). Null si alguien del grupo no cargó el suyo. Lo calcula la base. */
  porcentaje: number | null;
}

export interface Grupo {
  id: string;
  nombre: string;
  tipo: TipoEspacio;
  /** Los que están hoy. */
  integrantes: Integrante[];
  /** Los que se fueron: solo para mostrar su nombre en los gastos viejos. */
  seFueron: { id: MiembroId; nombre: string }[];
  /** Código para invitar. Lo ven todos los del grupo. */
  codigo: string;
  /** Quien lo administra: lo puede borrar. Si se va, pasa a otra persona. */
  anfitrion: string | null;
  /** Quien lo creó: no cambia aunque lo administre otra persona. */
  creadoPor: string | null;
  creadoEn: string;
  /** Gastos saldados que no se mandaron porque el plan gratis muestra los últimos 10. */
  saldadosOcultos: number;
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
 * Pago de la parte de un gasto. Se salda gasto por gasto: quien tiene que pasar avisa «Ya te
 * pagué» (avisado) y quien recibe confirma «Sí, me llegó» (confirmado). Sin pago = pendiente.
 */
export type EstadoPago = "avisado" | "confirmado";

export interface PagoDeParte {
  grupoId: string;
  gastoId: string;
  de: MiembroId;
  para: MiembroId;
  montoCentavos: number;
  estado: EstadoPago;
  avisadoEn: string | null;
  confirmadoEn: string | null;
}

export interface Estado {
  usuario: Usuario | null;
  grupos: Grupo[];
  gastos: GastoGuardado[];
  pagos: PagoDeParte[];
}

export const LIMITE_GRUPOS: Record<Plan, number> = { gratis: 1, premium: Infinity };

export const TEXTO_REPARTO: Record<ModoReparto["tipo"], string> = {
  proporcional: "según ingresos",
  igualitario: "partes iguales",
  manual: "a mano",
};

export const CATEGORIAS = ["Alquiler", "Servicios", "Súper", "Casa", "Salidas", "Otros"] as const;

/**
 * Deja un texto listo para guardar: sin espacios de más y sin caracteres invisibles o de control,
 * que sirven para hacerse pasar por otra persona (dos «Juli» que se ven iguales) o para dar vuelta
 * el texto en pantalla. No prohíbe comillas, acentos ni signos: «O'Brien» o «Casa <3» valen. Contra
 * la inyección de SQL o de HTML no hace falta filtrar letras: la base recibe el texto como dato
 * aparte de la consulta, y React lo muestra como texto.
 */
function limpiar(texto: unknown): string {
  return (typeof texto === "string" ? texto : "")
    .normalize("NFC")
    .replace(/\s+/g, " ")
    .replace(/[\u0000-\u001F\u007F-\u009F\u00AD\u200B\u200E\u200F\u2028-\u202E\u2060-\u2069\uFEFF]/g, "")
    .trim();
}

function exigir(condicion: unknown, mensaje: string): asserts condicion {
  if (!condicion) throw new Error(mensaje);
}

// ---------------------------------------------------------------------------
// Grupos
// ---------------------------------------------------------------------------

/** El id de la persona usuaria si está en el grupo. */
export function miIdEn(estado: Estado, grupo: Grupo): MiembroId | null {
  const id = estado.usuario?.id;
  return id && grupo.integrantes.some((i) => i.id === id) ? id : null;
}

/** El nombre de alguien del grupo, aunque ya se haya ido. */
export function nombreEn(grupo: Grupo, id: MiembroId): string {
  return (
    grupo.integrantes.find((i) => i.id === id)?.nombre ??
    grupo.seFueron.find((i) => i.id === id)?.nombre ??
    "Alguien"
  );
}

export function soyAnfitrion(estado: Estado, grupo: Grupo): boolean {
  return Boolean(estado.usuario) && grupo.anfitrion === estado.usuario?.id;
}

export function puedeCrearGrupo(estado: Estado): boolean {
  const u = estado.usuario;
  if (!u) return false;
  // Cuentan los que creó y sigue administrando. Unirse a otros, o heredar uno, no tiene límite.
  return estado.grupos.filter((g) => g.anfitrion === u.id && g.creadoPor === u.id).length < LIMITE_GRUPOS[u.plan];
}

export interface DatosGrupo {
  nombre: string;
  tipo: TipoEspacio;
}

/** Limpia y valida un grupo nuevo. La usa la acción del servidor antes de crearlo. */
export function validarGrupo(d: DatosGrupo): DatosGrupo {
  const nombre = limpiar(d.nombre);
  exigir(nombre.length > 0, "Ponele un nombre al grupo.");
  exigir(nombre.length <= 40, "El nombre del grupo es muy largo.");
  exigir(d.tipo === "pareja" || d.tipo === "grupo", "Elegí si es en pareja o con amigos.");
  return { nombre, tipo: d.tipo };
}

/**
 * ¿Puede salir del grupo? Solo si no queda nada pendiente con esa persona: ni partes que le
 * tienen que pasar ni partes que tiene que pasar. La base lo vuelve a revisar.
 */
export function puedeSalir(estado: Estado, grupo: Grupo): boolean {
  const yo = miIdEn(estado, grupo);
  if (!yo) return false;
  return gastosDe(estado, grupo.id).every((g) => {
    const s = situacionPara(estado, g, yo);
    return s.tipo === "saldado" || s.tipo === "entre_otros";
  });
}

// ---------------------------------------------------------------------------
// Invitaciones
// ---------------------------------------------------------------------------

/** Lo que escribió la persona, en mayúsculas y sin espacios ni guiones (igual que la base). */
export function limpiarCodigo(texto: string): string {
  return texto.replace(/[^A-Za-z0-9]/g, "").toUpperCase();
}

/** Saca el código de lo que hayan pegado: el código solo, el link o el mensaje entero con el link. */
export function codigoDeTexto(texto: string): string {
  const enElLink = /\/unirse\/([^\s/?#]+)/i.exec(texto);
  return limpiarCodigo(enElLink ? enElLink[1] : texto);
}

/** 8 caracteres, sin los que se confunden (0/O, 1/I). */
export function esCodigoValido(codigo: string): boolean {
  return /^[A-HJ-NP-Z2-9]{8}$/.test(codigo);
}

/** Dónde se abre una invitación: convive.app/unirse/ABCD2345. */
export function rutaDeInvitacion(codigo: string): string {
  return `/unirse/${codigo}`;
}

/**
 * Después de entrar con Google solo se vuelve a una invitación. Así nadie puede armar un link
 * que, después del login, mande a otro sitio.
 */
export function esRutaDeInvitacion(ruta: unknown): ruta is string {
  return typeof ruta === "string" && /^\/unirse\/[A-HJ-NP-Z2-9]{8}$/.test(ruta);
}

// ---------------------------------------------------------------------------
// Perfil
// ---------------------------------------------------------------------------

export interface DatosPerfil {
  nombre: string;
  ingresoCentavos: number | null;
  alias: string;
}

/** Las reglas del Banco Central para un alias, o los 22 números de un CVU o CBU. La base pide lo mismo. */
const ALIAS_O_CVU = /^(?:[A-Za-z0-9.-]{6,20}|[0-9]{22})$/;

/** Limpia y valida el perfil. La usan las acciones del servidor antes de guardar. */
export function validarPerfil(d: DatosPerfil): DatosPerfil {
  const nombre = limpiar(d.nombre);
  exigir(nombre.length > 0, "Contanos cómo te llamás.");
  exigir(nombre.length <= 40, "El nombre es muy largo.");
  exigir(
    d.ingresoCentavos === null || (Number.isSafeInteger(d.ingresoCentavos) && d.ingresoCentavos > 0),
    "El ingreso tiene que ser un monto mayor a cero.",
  );
  const alias = limpiar(d.alias).replace(/ /g, "");
  exigir(
    alias === "" || ALIAS_O_CVU.test(alias),
    "Revisá el alias: tiene de 6 a 20 letras, números, puntos o guiones. Si es un CVU o CBU, son 22 números.",
  );
  return { nombre, ingresoCentavos: d.ingresoCentavos, alias };
}

export interface DatosArrepentimiento {
  mail: string;
  /** Número de pago de Mercado Pago, si lo tiene a mano. */
  pago: string;
}

export function validarArrepentimiento(d: DatosArrepentimiento): DatosArrepentimiento {
  const mail = limpiar(d.mail).toLowerCase();
  exigir(mail.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(mail), "Escribí el mail con el que entrás a Convive.");
  const pago = limpiar(d.pago).replace(/[ #]/g, "");
  exigir(pago === "" || /^[0-9]{1,30}$/.test(pago), "El número de pago son solo números. Si no lo tenés, dejalo vacío.");
  return { mail, pago };
}

/** Con Premium se ve el historial completo de gastos saldados; gratis, los últimos 10. */
export function puedeVerHistorialCompleto(estado: Estado): boolean {
  return estado.usuario?.plan === "premium";
}

// ---------------------------------------------------------------------------
// Cargar un gasto
// ---------------------------------------------------------------------------

/**
 * Por qué no se puede repartir según ingresos en este grupo (o null si se puede).
 * Con `yo`, a quien mira la pantalla le habla de «tu ingreso» y no por su nombre.
 */
export function faltaParaProporcional(grupo: Grupo, yo?: MiembroId): string | null {
  const sinIngreso = grupo.integrantes.filter((i) => !i.tieneIngreso);
  if (sinIngreso.length === 0) return null;
  const faltaElMio = sinIngreso.some((i) => i.id === yo);
  const nombres = sinIngreso.filter((i) => i.id !== yo).map((i) => i.nombre).join(", ");
  const partes = [faltaElMio && "tu ingreso", nombres && `el ${faltaElMio ? "" : "ingreso "}de ${nombres}`];
  return `Para repartir según ingresos falta ${partes.filter(Boolean).join(" y ")}.`;
}

/** Forma de repartir que se propone al cargar un gasto en este grupo. */
export function repartoSugerido(grupo: Grupo): TipoReparto {
  const ints = grupo.integrantes;
  // El porcentaje sirve de peso igual que el ingreso: reparte en la misma proporción.
  const pesos = Object.fromEntries(ints.map((i) => [i.id, i.porcentaje ?? 0]));
  return modoPorDefecto(
    grupo.tipo,
    ints.map((i) => i.id),
    pesos,
  ).tipo;
}

/** Suma porcentajes redondeando a dos decimales: 33,3 + 33,3 + 33,4 da 100 y no 99,99999. */
export function sumaDePorcentajes(valores: number[]): number {
  return Math.round(valores.reduce((s, v) => s + v, 0) * 100) / 100;
}

/** 99.9 → "99,9", como se escribe acá. */
export function formatearPorcentaje(n: number): string {
  return String(n).replace(".", ",");
}

/** Calcula las partes de un gasto. `porcentajes` solo se usa en modo manual. */
export function calcularPartes(
  grupo: Grupo,
  montoCentavos: number,
  modo: TipoReparto,
  porcentajes: Record<MiembroId, number> = {},
): Record<MiembroId, number> {
  const ints = grupo.integrantes;
  let reparto: ModoReparto;
  if (modo === "proporcional") {
    const falta = faltaParaProporcional(grupo);
    if (falta) throw new Error(falta);
    reparto = {
      tipo: "proporcional",
      ingresos: Object.fromEntries(ints.map((i) => [i.id, i.porcentaje ?? 0])),
    };
  } else if (modo === "igualitario") {
    reparto = { tipo: "igualitario", miembros: ints.map((i) => i.id) };
  } else {
    const valores = ints.map((i) => porcentajes[i.id] ?? 0);
    exigir(
      valores.every((v) => typeof v === "number" && Number.isFinite(v) && v >= 0),
      "Los porcentajes no pueden ser negativos.",
    );
    const suma = sumaDePorcentajes(valores);
    if (suma !== 100) {
      throw new Error(`Los porcentajes tienen que sumar 100 % (ahora suman ${formatearPorcentaje(suma)} %).`);
    }
    reparto = {
      tipo: "manual",
      porcentajes: Object.fromEntries(ints.map((i) => [i.id, porcentajes[i.id] ?? 0])),
    };
  }
  return repartir(montoCentavos, pesosDelModo(reparto));
}

export interface DatosGasto {
  descripcion: string;
  categoria: string;
  montoCentavos: number;
  pagadoPor: MiembroId;
  modo: TipoReparto;
  porcentajes?: Record<MiembroId, number>;
  /** Lo que mostraba «Así queda» al guardar: el servidor revisa que sea lo mismo que va a guardar. */
  partesVistas?: Record<MiembroId, number>;
}

export interface GastoValidado {
  descripcion: string;
  categoria: string;
  montoCentavos: number;
  pagadoPor: MiembroId;
  modo: TipoReparto;
  partes: Record<MiembroId, number>;
}

/**
 * ¿Cambió el grupo entre que la persona vio «Así queda» y tocó guardar? Pasa si alguien se unió,
 * se fue o cambió su ingreso. Devuelve el mensaje para avisarle, o null si sigue todo igual.
 */
export function cambioDesdeLaVista(
  vistas: Record<MiembroId, number>,
  partes: Record<MiembroId, number>,
): string | null {
  const ids = Object.keys(partes);
  if (Object.keys(vistas).length !== ids.length || ids.some((id) => !(id in vistas))) {
    return "Alguien se sumó o se fue del grupo recién. Fijate cómo queda y guardalo de nuevo.";
  }
  if (ids.some((id) => vistas[id] !== partes[id])) {
    return "Los porcentajes del grupo cambiaron recién. Fijate cómo queda y guardalo de nuevo.";
  }
  return null;
}

/** El mismo tope que pone la base: hasta 999.999.999.999,99. */
const MONTO_MAXIMO = 99_999_999_999_999;

/**
 * Limpia, valida y reparte un gasto nuevo entre los integrantes de hoy. La usa la acción del
 * servidor: lo que guarda la base son estas partes, ya calculadas.
 */
export function validarGasto(grupo: Grupo, d: DatosGasto): GastoValidado {
  const descripcion = limpiar(d.descripcion);
  exigir(descripcion.length > 0, "Contá en qué fue el gasto.");
  exigir(descripcion.length <= 60, "La descripción es muy larga.");
  exigir(
    Number.isSafeInteger(d.montoCentavos) && d.montoCentavos > 0 && d.montoCentavos <= MONTO_MAXIMO,
    "El monto tiene que ser mayor a cero.",
  );
  exigir(
    grupo.integrantes.some((i) => i.id === d.pagadoPor),
    "Quien pagó tiene que ser del grupo.",
  );
  exigir(
    d.modo === "proporcional" || d.modo === "igualitario" || d.modo === "manual",
    "Elegí cómo lo reparten.",
  );
  const categoria = (CATEGORIAS as readonly string[]).includes(d.categoria) ? d.categoria : "Otros";
  return {
    descripcion,
    categoria,
    montoCentavos: d.montoCentavos,
    pagadoPor: d.pagadoPor,
    modo: d.modo,
    partes: calcularPartes(grupo, d.montoCentavos, d.modo, d.porcentajes ?? {}),
  };
}

// ---------------------------------------------------------------------------
// Saldar por gasto
// ---------------------------------------------------------------------------

export function gastosDe(estado: Estado, grupoId: string): GastoGuardado[] {
  return estado.gastos
    .filter((g) => g.grupoId === grupoId)
    .sort((a, b) => b.fecha.localeCompare(a.fecha));
}

/**
 * El día de un gasto: «29 dic» o «29 de diciembre». Siempre con la hora de Argentina: el servidor
 * está en UTC, y ahí un gasto de las diez de la noche ya es del día siguiente.
 */
export function formatearFecha(fecha: string, mes: "short" | "long"): string {
  return new Intl.DateTimeFormat("es-AR", {
    day: "numeric",
    month: mes,
    timeZone: "America/Argentina/Buenos_Aires",
  }).format(new Date(fecha));
}

export type EstadoParte = "pendiente" | EstadoPago;

/**
 * Los pagos agrupados por gasto (un Map<String, List<Pago>> de Java), para no recorrer la lista
 * entera por cada gasto. Se arma una vez por lista de pagos y se guarda mientras esa lista exista.
 */
const indices = new WeakMap<PagoDeParte[], Map<string, PagoDeParte[]>>();

function pagosDelGasto(estado: Estado, gastoId: string): PagoDeParte[] {
  let indice = indices.get(estado.pagos);
  if (!indice) {
    indice = new Map();
    for (const p of estado.pagos) {
      const lista = indice.get(p.gastoId);
      if (lista) lista.push(p);
      else indice.set(p.gastoId, [p]);
    }
    indices.set(estado.pagos, indice);
  }
  return indice.get(gastoId) ?? [];
}

export function pagoDe(estado: Estado, gastoId: string, de: MiembroId): PagoDeParte | undefined {
  return pagosDelGasto(estado, gastoId).find((p) => p.de === de);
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

/** ¿Lo puedo borrar? Solo quien lo cargó, y si nadie avisó ni confirmó un pago. La base lo vuelve a revisar. */
export function puedoBorrarGasto(estado: Estado, gasto: GastoGuardado): boolean {
  return gasto.cargadoPor === estado.usuario?.id && pagosDelGasto(estado, gasto.id).length === 0;
}

/** Cuántos gastos saldados se muestran en la lista del grupo con el plan gratis. */
export const SALDADOS_A_MOSTRAR = 10;

/** Cuándo quedó saldado un gasto: la última confirmación (o la fecha del gasto si no había nada que pasar). */
function saldadoEn(estado: Estado, gasto: GastoGuardado): string {
  return pagosDelGasto(estado, gasto.id)
    .filter((p) => p.estado === "confirmado" && p.confirmadoEn)
    .reduce((ultima, p) => (p.confirmadoEn! > ultima ? p.confirmadoEn! : ultima), gasto.fecha);
}

/**
 * Gastos del grupo separados para la lista: los pendientes (todos, del más nuevo al más viejo)
 * y los saldados (los últimos `limite`, del que se saldó más recién al más viejo).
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

/**
 * Con el plan gratis, el servidor manda solo los últimos 10 gastos saldados de cada grupo.
 * Un gasto saldado no cambia ningún saldo, así que sacarlo no altera las cuentas.
 */
export function recortarHistorial(estado: Estado): Estado {
  if (puedeVerHistorialCompleto(estado)) return estado;
  const ocultos = new Set<string>();
  const grupos = estado.grupos.map((g) => {
    const saldados = listaDeGastos(estado, g.id, Infinity).saldados;
    for (const gasto of saldados.slice(SALDADOS_A_MOSTRAR)) ocultos.add(gasto.id);
    return { ...g, saldadosOcultos: Math.max(0, saldados.length - SALDADOS_A_MOSTRAR) };
  });
  return {
    ...estado,
    grupos,
    gastos: estado.gastos.filter((g) => !ocultos.has(g.id)),
    pagos: estado.pagos.filter((p) => !ocultos.has(p.gastoId)),
  };
}

/**
 * Qué decir cuando mi saldo en el grupo da cero. Puede dar cero con gastos pendientes: si yo te
 * tengo que pasar lo mismo que vos a mí, se compensa, pero cada gasto se salda por su lado.
 */
export function situacionEnCero(
  estado: Estado,
  grupoId: string,
  yo: MiembroId,
): { texto: string; tengoPendientes: boolean } {
  const tipos = gastosDe(estado, grupoId).map((g) => situacionPara(estado, g, yo).tipo);
  const mios = tipos.filter((t) => t === "tengo_que_pasar" || t === "me_tienen_que_pasar").length;
  if (mios > 0) {
    return { texto: mios === 1 ? "Queda 1 gasto por saldar" : `Quedan ${mios} gastos por saldar`, tengoPendientes: true };
  }
  return { texto: tipos.includes("entre_otros") ? "Estás a mano" : "Están a mano", tengoPendientes: false };
}

/** Pagos confirmados del grupo, en el formato que usa el cálculo de saldos. */
export function pagosConfirmados(estado: Estado, grupoId: string) {
  return estado.pagos
    .filter((p) => p.grupoId === grupoId && p.estado === "confirmado")
    .map((p) => ({ de: p.de, para: p.para, montoCentavos: p.montoCentavos }));
}

/** Cómo está un gasto desde mi lado, para mostrarlo en la lista. */
export type SituacionGasto =
  | { tipo: "saldado" }
  | { tipo: "me_tienen_que_pasar"; montoCentavos: number; avisados: number }
  | { tipo: "tengo_que_pasar"; montoCentavos: number; avisado: boolean }
  | { tipo: "entre_otros" };

export function situacionPara(estado: Estado, gasto: GastoGuardado, yo: MiembroId): SituacionGasto {
  if (gastoSaldado(estado, gasto)) return { tipo: "saldado" };
  if (gasto.pagadoPor === yo) {
    const faltan = partesAPasar(gasto).filter((p) => estadoDeParte(estado, gasto.id, p.de) !== "confirmado");
    return {
      tipo: "me_tienen_que_pasar",
      montoCentavos: faltan.reduce((s, p) => s + p.montoCentavos, 0),
      avisados: faltan.filter((p) => estadoDeParte(estado, gasto.id, p.de) === "avisado").length,
    };
  }
  const mia = gasto.partes[yo] ?? 0;
  const estadoMio = estadoDeParte(estado, gasto.id, yo);
  if (mia > 0 && estadoMio !== "confirmado") {
    return { tipo: "tengo_que_pasar", montoCentavos: mia, avisado: estadoMio === "avisado" };
  }
  return { tipo: "entre_otros" };
}

/** Pagos que me avisaron y esperan que confirme, de todos mis grupos. Reemplaza la campanita. */
export function pagosPorConfirmar(estado: Estado): PagoDeParte[] {
  const yo = estado.usuario?.id;
  return estado.pagos
    .filter((p) => p.para === yo && p.estado === "avisado")
    .sort((a, b) => (b.avisadoEn ?? "").localeCompare(a.avisadoEn ?? ""));
}

/**
 * Lo que me toca pasar y todavía no avisé, de todos mis grupos: primero lo más viejo. Es por gasto
 * y no por saldo, porque se salda gasto por gasto.
 */
export function partesPorPasar(estado: Estado): { gasto: GastoGuardado; montoCentavos: number }[] {
  const yo = estado.usuario?.id;
  if (!yo) return [];
  return estado.gastos
    .flatMap((gasto) => {
      const s = situacionPara(estado, gasto, yo);
      return s.tipo === "tengo_que_pasar" && !s.avisado ? [{ gasto, montoCentavos: s.montoCentavos }] : [];
    })
    .sort((a, b) => a.gasto.fecha.localeCompare(b.gasto.fecha));
}

// ---------------------------------------------------------------------------
// Primeros pasos
// ---------------------------------------------------------------------------

export interface PasosGuia {
  /** Creó un grupo o se unió a uno. */
  grupo: boolean;
  /** Ya hay alguien más en alguno de sus grupos (o compartió el código en esta visita). */
  invito: boolean;
  /** Cargó su primer gasto: con eso la guía se completa y no vuelve. */
  gasto: boolean;
}

export function pasosDeLaGuia(estado: Estado, compartioAhora = false): PasosGuia {
  return {
    grupo: estado.grupos.length > 0,
    invito: compartioAhora || estado.grupos.some((g) => g.integrantes.length > 1),
    gasto: Boolean(estado.usuario?.tutorialVisto),
  };
}
