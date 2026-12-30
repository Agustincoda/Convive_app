import { test } from "node:test";
import assert from "node:assert/strict";
import {
  cambioDesdeLaVista,
  codigoDeTexto,
  esCodigoValido,
  esRutaDeInvitacion,
  estadoDeParte,
  faltaParaProporcional,
  formatearFecha,
  gastoSaldado,
  gastosDe,
  limpiarCodigo,
  listaDeGastos,
  miIdEn,
  nombreEn,
  pagosConfirmados,
  pagosPorConfirmar,
  partesPorPasar,
  pasosDeLaGuia,
  puedeCrearGrupo,
  puedeSalir,
  puedeVerHistorialCompleto,
  puedoBorrarGasto,
  recortarHistorial,
  repartoSugerido,
  situacionEnCero,
  situacionPara,
  soyAnfitrion,
  validarGasto,
  validarGrupo,
  validarPerfil,
  type DatosGasto,
  type Estado,
  type GastoGuardado,
  type Grupo,
  type PagoDeParte,
  type Usuario,
} from "./modelo.ts";
import { cuentasConCadaUno, type TipoEspacio } from "./reparto.ts";

const YO = "yo";

function conCuenta(ingreso: number | null = 900_000_00): Estado {
  return {
    grupos: [],
    gastos: [],
    pagos: [],
    usuario: {
      id: YO,
      nombre: "Agus",
      ingresoCentavos: ingreso,
      alias: "agus.mp",
      plan: "gratis",
      email: null,
      tutorialVisto: false,
      creadoEn: "2026-12-10T12:00:00.000Z",
    },
  };
}

/** Como si la base devolviera el perfil con esos cambios. */
function conPerfil(estado: Estado, cambios: Partial<Usuario>): Estado {
  return { ...estado, usuario: { ...estado.usuario!, ...cambios } };
}

/**
 * Suma un grupo como lo devolvería la base: yo primero, después los demás (id = nombre en
 * minúscula) y el porcentaje calculado igual que integrantes_de_mis_grupos().
 */
function conGrupo(
  estado: Estado,
  tipo: TipoEspacio,
  otros: [nombre: string, ingreso: number | null][],
  anfitrion: string | null = YO,
  creadoPor: string | null = anfitrion,
): { estado: Estado; grupo: Grupo } {
  const u = estado.usuario!;
  const personas = [[YO, u.nombre, u.ingresoCentavos] as const, ...otros.map(([n, i]) => [n.toLowerCase(), n, i] as const)];
  const todos = personas.every(([, , i]) => i !== null);
  const total = personas.reduce((s, [, , i]) => s + (i ?? 0), 0);
  const grupo: Grupo = {
    id: `g${estado.grupos.length + 1}`,
    nombre: tipo === "pareja" ? "Casa" : "Amigos",
    tipo,
    codigo: "ABCD2345",
    anfitrion,
    creadoPor,
    seFueron: [],
    saldadosOcultos: 0,
    creadoEn: "2026-12-10T12:00:00.000Z",
    integrantes: personas.map(([id, nombre, ingreso]) => ({
      id,
      nombre,
      alias: "",
      tieneIngreso: ingreso !== null,
      porcentaje: todos ? ((ingreso ?? 0) * 100) / total : null,
    })),
  };
  return { estado: { ...estado, grupos: [...estado.grupos, grupo] }, grupo };
}

test("textos: se guardan como se escriben, sin caracteres invisibles", () => {
  const nombre = (n: unknown) => validarPerfil({ nombre: n as string, ingresoCentavos: null, alias: "" }).nombre;
  // Signos que en otro lado serían peligrosos: acá son texto y nada más.
  for (const n of ["O'Brien", "Casa <3", "'; drop table perfiles; --", "<script>alert(1)</script>", "Ñandú 👨‍👩‍👧"]) {
    assert.equal(nombre(n), n);
  }
  assert.equal(nombre("Ju\u200Bli"), "Juli"); // espacio de ancho cero
  assert.equal(nombre("\u202EiluJ"), "iluJ"); // da vuelta el texto en pantalla
  assert.equal(nombre("Ana\n\tMaría"), "Ana María");
  for (const vacio of ["\u200B", "   ", null, 7, { $gt: "" }]) assert.throws(() => nombre(vacio), /llamás/);
});

test("perfil: limpia espacios y valida nombre, ingreso y alias", () => {
  assert.deepEqual(validarPerfil({ nombre: "  Agus  C ", ingresoCentavos: null, alias: " agus.mp " }), {
    nombre: "Agus C",
    ingresoCentavos: null,
    alias: "agus.mp",
  });
  const bien = { nombre: "Agus", ingresoCentavos: 900_000_00, alias: "" };
  assert.throws(() => validarPerfil({ ...bien, nombre: "  " }), /llamás/);
  assert.throws(() => validarPerfil({ ...bien, nombre: "a".repeat(41) }), /muy largo/);
  assert.throws(() => validarPerfil({ ...bien, ingresoCentavos: 0 }), /ingreso/);
  assert.throws(() => validarPerfil({ ...bien, ingresoCentavos: 1000.5 }), /ingreso/);
  for (const alias of ["a".repeat(21), "corto", "con_guion_bajo", "ñandu.mp", "http://sitio.com/x", "1".repeat(21)]) {
    assert.throws(() => validarPerfil({ ...bien, alias }), /alias/, alias);
  }
  assert.equal(validarPerfil({ ...bien, alias: "0000003100 0123456789 01" }).alias, "0000003100012345678901");
});

test("grupo: limpia el nombre y valida el tipo", () => {
  assert.deepEqual(validarGrupo({ nombre: "  Nuestra   casa ", tipo: "pareja" }), { nombre: "Nuestra casa", tipo: "pareja" });
  assert.throws(() => validarGrupo({ nombre: " ", tipo: "grupo" }), /nombre/);
  assert.throws(() => validarGrupo({ nombre: "a".repeat(41), tipo: "grupo" }), /largo/);
  assert.throws(() => validarGrupo({ nombre: "Casa", tipo: "otro" as TipoEspacio }), /pareja/);
});

test("invitaciones: el código se escribe como venga y solo se vuelve a /unirse/CÓDIGO", () => {
  assert.equal(limpiarCodigo(" abcd-2345 "), "ABCD2345");
  for (const pegado of [
    "abcd 2345",
    "https://convive.app/unirse/ABCD2345",
    "Sumate a «Casa» en Convive. https://convive.app/unirse/abcd2345?x=1",
  ]) {
    assert.equal(codigoDeTexto(pegado), "ABCD2345", pegado);
  }
  assert.equal(esCodigoValido("ABCD2345"), true);
  assert.equal(esCodigoValido("ABCD234"), false);
  assert.equal(esCodigoValido("ABCDO123"), false); // O, 1: no se usan
  assert.equal(esRutaDeInvitacion("/unirse/ABCD2345"), true);
  for (const malo of ["//sitio-malo.com", "https://sitio-malo.com/unirse/ABCD2345", "/unirse/ABCD2345/../x", "/perfil", null]) {
    assert.equal(esRutaDeInvitacion(malo), false, String(malo));
  }
});

test("Premium habilita más grupos e historial completo", () => {
  const { estado: gratis } = conGrupo(conCuenta(), "pareja", []);
  assert.equal(puedeCrearGrupo(gratis), false);
  assert.equal(puedeVerHistorialCompleto(gratis), false);
  const premium = conPerfil(gratis, { plan: "premium" });
  assert.equal(puedeCrearGrupo(premium), true);
  assert.equal(puedeVerHistorialCompleto(premium), true);
});

test("plan gratis: cuentan los grupos que creaste, no a los que te uniste ni los que heredaste", () => {
  assert.equal(puedeCrearGrupo(conCuenta()), true);
  const { estado } = conGrupo(conCuenta(), "grupo", [["Ana", null]], "ana");
  assert.equal(puedeCrearGrupo(estado), true);
  assert.equal(puedeCrearGrupo(conGrupo(estado, "pareja", []).estado), false);
  // Ana lo creó, se fue y ahora lo administro yo: no me gasta el lugar.
  const heredado = conGrupo(conCuenta(), "grupo", [], YO, "ana").estado;
  assert.equal(puedeCrearGrupo(heredado), true);
  assert.equal(puedeCrearGrupo(conGrupo(heredado, "pareja", []).estado), false);
});

test("estoy en el grupo solo si figuro entre sus integrantes", () => {
  const { estado, grupo } = conGrupo(conCuenta(), "pareja", [["Juli", null]]);
  assert.equal(miIdEn(estado, grupo), YO);
  const ajeno: Grupo = { ...grupo, integrantes: grupo.integrantes.filter((i) => i.id !== YO) };
  assert.equal(miIdEn(estado, ajeno), null);
});

test("reparto sugerido: pareja con ingresos → proporcional; grupo → mitad y mitad", () => {
  assert.equal(repartoSugerido(conGrupo(conCuenta(), "pareja", []).grupo), "igualitario"); // todavía sola
  assert.equal(repartoSugerido(conGrupo(conCuenta(), "pareja", [["Juli", 600_000_00]]).grupo), "proporcional");
  assert.equal(repartoSugerido(conGrupo(conCuenta(), "pareja", [["Juli", null]]).grupo), "igualitario");
  assert.equal(repartoSugerido(conGrupo(conCuenta(), "grupo", [["Ana", 500_000_00]]).grupo), "igualitario");
});

// ---------------------------------------------------------------------------
// Gastos: lo que el servidor valida y reparte antes de guardar
// ---------------------------------------------------------------------------

let reloj = 0;
/** Una fecha que avanza un segundo cada vez, como si las cosas pasaran en orden. */
const ahora = () => new Date(Date.UTC(2026, 11, 10, 12, 0, reloj++)).toISOString();

/** Lo que haría la acción cargarGasto: validar y repartir; y la base: guardarlo. */
function conGasto(estado: Estado, grupo: Grupo, datos: DatosGasto): { estado: Estado; gasto: GastoGuardado } {
  const v = validarGasto(grupo, datos);
  const gasto: GastoGuardado = {
    id: `gasto${estado.gastos.length + 1}`,
    grupoId: grupo.id,
    descripcion: v.descripcion,
    categoria: v.categoria,
    montoCentavos: v.montoCentavos,
    pagadoPor: v.pagadoPor,
    partes: v.partes,
    modo: v.modo,
    fecha: ahora(),
    cargadoPor: estado.usuario!.id,
  };
  return { estado: { ...estado, gastos: [...estado.gastos, gasto] }, gasto };
}

/** Como lo devuelve la base después de «Ya te pagué» o «Sí, me llegó». */
function conPago(estado: Estado, gasto: GastoGuardado, de: string, como: PagoDeParte["estado"]): Estado {
  const pago: PagoDeParte = {
    grupoId: gasto.grupoId,
    gastoId: gasto.id,
    de,
    para: gasto.pagadoPor,
    montoCentavos: gasto.partes[de],
    estado: como,
    avisadoEn: ahora(),
    confirmadoEn: como === "confirmado" ? ahora() : null,
  };
  return { ...estado, pagos: [...estado.pagos.filter((p) => !(p.gastoId === gasto.id && p.de === de)), pago] };
}

const gastoBase = { descripcion: "Súper", categoria: "Súper", montoCentavos: 1_000, pagadoPor: YO, modo: "igualitario" as const };

test("gasto de 150.000 en grupo de 3, mitad y mitad: 50.000 cada uno", () => {
  const { grupo } = conGrupo(conCuenta(), "grupo", [["Ana", null], ["Beto", null]]);
  const v = validarGasto(grupo, { ...gastoBase, descripcion: "Asado", montoCentavos: 150_000_00 });
  assert.deepEqual(v.partes, { [YO]: 50_000_00, ana: 50_000_00, beto: 50_000_00 });
});

test("según ingresos: reparte con el porcentaje de la base, al centavo", () => {
  // 900.000 y 600.000: 60 % y 40 %. 1.000,01 no se divide exacto; el centavo va a quien tiene mayor resto.
  const { grupo } = conGrupo(conCuenta(), "pareja", [["Juli", 600_000_00]]);
  const v = validarGasto(grupo, { ...gastoBase, montoCentavos: 1_000_01, modo: "proporcional" });
  assert.deepEqual(v.partes, { [YO]: 600_01, juli: 400_00 });
});

test("proporcional exige el ingreso de todos", () => {
  const { grupo } = conGrupo(conCuenta(), "pareja", [["Juli", null]]);
  assert.match(faltaParaProporcional(grupo)!, /falta el ingreso de Juli\.$/);
  // A quien le falta el suyo no se le habla por su nombre.
  assert.match(faltaParaProporcional(grupo, "juli")!, /falta tu ingreso\.$/);
  const ninguno = conGrupo(conCuenta(null), "pareja", [["Juli", null]]).grupo;
  assert.match(faltaParaProporcional(ninguno, YO)!, /falta tu ingreso y el de Juli\.$/);
  assert.throws(() => validarGasto(grupo, { ...gastoBase, modo: "proporcional" }), /Juli/);
});

test("reparto a mano: porcentajes que sumen 100 y no negativos", () => {
  const { grupo } = conGrupo(conCuenta(), "pareja", [["Juli", null]]);
  const base = { ...gastoBase, montoCentavos: 100_000_00, modo: "manual" as const };
  assert.throws(() => validarGasto(grupo, { ...base, porcentajes: { [YO]: 70, juli: 20 } }), /100/);
  assert.throws(() => validarGasto(grupo, { ...base, porcentajes: { [YO]: 120, juli: -20 } }), /negativos/);
  const v = validarGasto(grupo, { ...base, porcentajes: { [YO]: 70, juli: 30 } });
  assert.deepEqual(v.partes, { [YO]: 70_000_00, juli: 30_000_00 });
});

test("a mano con decimales: 33,3 + 33,3 + 33,4 suma 100, y el aviso se lee bien", () => {
  const { grupo } = conGrupo(conCuenta(), "grupo", [["Ana", null], ["Beto", null]]);
  const base = { ...gastoBase, montoCentavos: 1_000_00, modo: "manual" as const };
  const v = validarGasto(grupo, { ...base, porcentajes: { [YO]: 33.3, ana: 33.3, beto: 33.4 } });
  assert.deepEqual(v.partes, { [YO]: 333_00, ana: 333_00, beto: 334_00 });
  // Sumados así nomás dan 99.89999999999999.
  assert.throws(() => validarGasto(grupo, { ...base, porcentajes: { [YO]: 33.3, ana: 33.3, beto: 33.3 } }), /suman 99,9 %/);
});

test("si el grupo cambió mientras cargaba el gasto, se avisa en vez de guardar otro reparto", () => {
  const solo = validarGasto(conGrupo(conCuenta(), "pareja", []).grupo, gastoBase).partes;
  const conJuli = validarGasto(conGrupo(conCuenta(), "pareja", [["Juli", 600_000_00]]).grupo, gastoBase).partes;
  assert.equal(cambioDesdeLaVista(conJuli, conJuli), null);
  assert.match(cambioDesdeLaVista(solo, conJuli)!, /se sumó o se fue/); // Juli se unió
  assert.match(cambioDesdeLaVista(conJuli, solo)!, /se sumó o se fue/); // Juli se fue
  assert.match(cambioDesdeLaVista({ [YO]: 600, juli: 400 }, { [YO]: 500, juli: 500 })!, /porcentajes/); // cambió un ingreso
});

test("validar gasto: limpia, revisa y nunca acepta centavos partidos", () => {
  const { grupo } = conGrupo(conCuenta(), "grupo", [["Ana", null]]);
  const v = validarGasto(grupo, { ...gastoBase, descripcion: "  Súper   del sábado ", categoria: "Inventada" });
  assert.equal(v.descripcion, "Súper del sábado");
  assert.equal(v.categoria, "Otros");
  assert.throws(() => validarGasto(grupo, { ...gastoBase, descripcion: " " }), /en qué/);
  assert.throws(() => validarGasto(grupo, { ...gastoBase, descripcion: "a".repeat(61) }), /larga/);
  assert.throws(() => validarGasto(grupo, { ...gastoBase, montoCentavos: 0 }), /mayor a cero/);
  assert.throws(() => validarGasto(grupo, { ...gastoBase, montoCentavos: 10.5 }), /mayor a cero/);
  assert.throws(() => validarGasto(grupo, { ...gastoBase, montoCentavos: 10 ** 15 }), /mayor a cero/);
  assert.throws(() => validarGasto(grupo, { ...gastoBase, pagadoPor: "x" }), /del grupo/);
  assert.throws(() => validarGasto(grupo, { ...gastoBase, modo: "otro" as "manual" }), /reparten/);
  // Las partes siempre suman el total, en centavos enteros: es lo que la base vuelve a exigir.
  const impar = validarGasto(grupo, { ...gastoBase, montoCentavos: 1_001 });
  assert.equal(Object.values(impar.partes).reduce((s, v) => s + v, 0), 1_001);
  assert.ok(Object.values(impar.partes).every(Number.isInteger));
});

test("si cambia el ingreso, los gastos viejos no se recalculan", () => {
  let { estado, grupo } = conGrupo(conCuenta(), "pareja", [["Juli", 600_000_00]]);
  const cargado = conGasto(estado, grupo, { ...gastoBase, montoCentavos: 100_000_00, modo: "proporcional" });
  estado = cargado.estado;
  // La base devuelve el grupo con los porcentajes nuevos (50 % y 50 %); el gasto guardado queda igual.
  ({ grupo } = conGrupo({ ...conPerfil(estado, { ingresoCentavos: 600_000_00 }), grupos: [] }, "pareja", [["Juli", 600_000_00]]));
  assert.equal(grupo.integrantes[0].porcentaje, 50);
  assert.equal(estado.gastos[0].partes[YO], 60_000_00);
});

// ---------------------------------------------------------------------------
// Saldar por gasto
// ---------------------------------------------------------------------------

/** Grupo de 3 (yo, Ana, Beto) con un asado de 150.000 que pagué yo. */
function asado() {
  const creado = conGrupo(conCuenta(), "grupo", [["Ana", null], ["Beto", null]]);
  const { estado, gasto } = conGasto(creado.estado, creado.grupo, {
    ...gastoBase,
    descripcion: "Asado",
    montoCentavos: 150_000_00,
  });
  return { estado, grupo: creado.grupo, gasto, yo: YO, ana: "ana", beto: "beto" };
}

test("saldar: Ana avisa, confirmo y baja el saldo; Beto en efectivo y queda saldado", () => {
  const { estado: e0, grupo, gasto, yo, ana, beto } = asado();
  const saldo = (e: Estado) => cuentasConCadaUno(yo, gastosDe(e, grupo.id), pagosConfirmados(e, grupo.id));
  assert.deepEqual(situacionPara(e0, gasto, yo), { tipo: "me_tienen_que_pasar", montoCentavos: 100_000_00, avisados: 0 });

  let e = conPago(e0, gasto, ana, "avisado");
  assert.equal(estadoDeParte(e, gasto.id, ana), "avisado");
  assert.deepEqual(pagosPorConfirmar(e).map((p) => p.de), [ana]);
  assert.deepEqual(situacionPara(e, gasto, yo), { tipo: "me_tienen_que_pasar", montoCentavos: 100_000_00, avisados: 1 });
  // Avisado todavía no descuenta: falta que confirme.
  assert.deepEqual(saldo(e), { [ana]: 50_000_00, [beto]: 50_000_00 });

  e = conPago(e, gasto, ana, "confirmado");
  assert.deepEqual(pagosPorConfirmar(e), []);
  assert.deepEqual(saldo(e), { [beto]: 50_000_00 });
  assert.equal(gastoSaldado(e, gasto), false);

  e = conPago(e, gasto, beto, "confirmado");
  assert.equal(gastoSaldado(e, gasto), true);
  assert.deepEqual(saldo(e), {});
  assert.deepEqual(situacionPara(e, gasto, yo), { tipo: "saldado" });
});

test("cómo ve un gasto quien tiene que pasar, y quien está afuera", () => {
  const { estado: e0, grupo, gasto, ana } = asado();
  const comoAna: Estado = conPerfil(e0, { id: ana });
  assert.deepEqual(situacionPara(comoAna, gasto, ana), { tipo: "tengo_que_pasar", montoCentavos: 50_000_00, avisado: false });
  assert.deepEqual(situacionPara(conPago(comoAna, gasto, ana, "avisado"), gasto, ana), {
    tipo: "tengo_que_pasar",
    montoCentavos: 50_000_00,
    avisado: true,
  });
  // Alguien que se sumó después no tiene parte en este gasto.
  assert.deepEqual(situacionPara(e0, gasto, "nueva"), { tipo: "entre_otros" });
  assert.equal(nombreEn(grupo, ana), "Ana");
});

test("lo que me toca pasar: por gasto, primero lo más viejo, y se va al avisar", () => {
  const { estado: e0, grupo, gasto, ana } = asado();
  assert.deepEqual(partesPorPasar(e0), []); // a quien pagó no le toca pasar nada

  const { estado: e1, gasto: hielo } = conGasto(e0, grupo, { ...gastoBase, descripcion: "Hielo", montoCentavos: 300_00 });
  const comoAna: Estado = conPerfil({ ...e1, gastos: [hielo, gasto] }, { id: ana });
  assert.deepEqual(
    partesPorPasar(comoAna).map((p) => [p.gasto.id, p.montoCentavos]),
    [[gasto.id, 50_000_00], [hielo.id, 100_00]],
  );
  // Con «Ya te pagué» deja de figurar, aunque falte que confirmen.
  assert.deepEqual(partesPorPasar(conPago(comoAna, gasto, ana, "avisado")).map((p) => p.gasto.id), [hielo.id]);
  assert.deepEqual(partesPorPasar({ ...comoAna, usuario: null }), []);
});

test("saldo en cero: no dice que están a mano si quedan gastos por saldar", () => {
  const { estado: e0, grupo, gasto, yo, ana, beto } = asado();
  const cero = (e: Estado) => situacionEnCero(e, grupo.id, yo);
  // Ana y Beto pagaron otro asado igual cada uno: con cada uno se compensa, pero son tres gastos.
  const otro = { ...gastoBase, descripcion: "Otro asado", montoCentavos: 150_000_00 };
  const { estado: e1, gasto: deAna } = conGasto(e0, grupo, { ...otro, pagadoPor: ana });
  const { estado: e2, gasto: deBeto } = conGasto(e1, grupo, { ...otro, pagadoPor: beto });
  assert.deepEqual(cuentasConCadaUno(yo, gastosDe(e2, grupo.id), pagosConfirmados(e2, grupo.id)), {});
  assert.deepEqual(cero(e2), { texto: "Quedan 3 gastos por saldar", tengoPendientes: true });

  // Saldado lo mío, queda lo que se tienen que pasar entre Ana y Beto.
  let e = conPago(conPago(e2, gasto, ana, "confirmado"), gasto, beto, "confirmado");
  e = conPago(conPago(e, deAna, yo, "confirmado"), deBeto, yo, "confirmado");
  assert.deepEqual(cero(e), { texto: "Estás a mano", tengoPendientes: false });
  e = conPago(conPago(e, deAna, beto, "confirmado"), deBeto, ana, "confirmado");
  assert.deepEqual(cero(e), { texto: "Están a mano", tengoPendientes: false });
});

test("borrar un gasto: solo quien lo cargó y mientras no haya pagos", () => {
  const { estado: e0, gasto, ana } = asado();
  assert.equal(puedoBorrarGasto(e0, gasto), true);
  assert.equal(puedoBorrarGasto(conPerfil(e0, { id: ana }), gasto), false);
  assert.equal(puedoBorrarGasto(conPago(e0, gasto, ana, "avisado"), gasto), false);
});

test("lista: pendientes arriba y solo los últimos 10 saldados, por fecha en que se saldaron", () => {
  const { estado: e0, grupo, ana, beto } = asado();
  let e = e0;
  for (let i = 1; i <= 12; i++) {
    e = conGasto(e, grupo, { ...gastoBase, descripcion: `Gasto ${i}`, montoCentavos: 3_000_00 }).estado;
  }
  // Se saldan en orden inverso al que se cargaron: el «Gasto 1» es el último en saldarse.
  for (let i = 12; i >= 1; i--) {
    const g = e.gastos.find((x) => x.descripcion === `Gasto ${i}`)!;
    e = conPago(conPago(e, g, ana, "confirmado"), g, beto, "confirmado");
  }
  const lista = listaDeGastos(e, grupo.id);
  assert.deepEqual(lista.pendientes.map((g) => g.descripcion), ["Asado"]);
  assert.equal(lista.saldados.length, 10);
  assert.equal(lista.saldadosSinMostrar, 2);
  assert.equal(lista.saldados[0].descripcion, "Gasto 1");
  assert.equal(lista.saldados[9].descripcion, "Gasto 10");

  // Gratis: el servidor no manda los 2 más viejos, y el saldo no cambia.
  const recortado = recortarHistorial(e);
  assert.equal(gastosDe(recortado, grupo.id).length, 11);
  assert.equal(recortado.grupos[0].saldadosOcultos, 2);
  assert.ok(recortado.pagos.every((p) => recortado.gastos.some((g) => g.id === p.gastoId)));
  const saldo = (x: Estado) => cuentasConCadaUno(YO, gastosDe(x, grupo.id), pagosConfirmados(x, grupo.id));
  assert.deepEqual(saldo(recortado), saldo(e));
  // Premium: viaja todo.
  assert.equal(recortarHistorial(conPerfil(e, { plan: "premium" })).gastos.length, 13);
});

// ---------------------------------------------------------------------------
// Salir de un grupo
// ---------------------------------------------------------------------------

test("salir: solo sin partes pendientes, ni para pasar ni para recibir", () => {
  const { estado: e0, grupo, gasto, ana, beto } = asado();
  assert.equal(soyAnfitrion(e0, grupo), true);
  // Me tienen que pasar: no puedo salir. A Ana le falta pasar: ella tampoco.
  assert.equal(puedeSalir(e0, grupo), false);
  assert.equal(puedeSalir(conPerfil(e0, { id: ana }), grupo), false);
  const saldado = conPago(conPago(e0, gasto, ana, "confirmado"), gasto, beto, "confirmado");
  assert.equal(puedeSalir(saldado, grupo), true);
  // Beto todavía no confirmó: con un gasto donde Ana no tiene nada que ver, Ana puede salir.
  assert.equal(puedeSalir(conPerfil(conPago(e0, gasto, ana, "confirmado"), { id: ana }), grupo), true);
});

// ---------------------------------------------------------------------------
// Primeros pasos
// ---------------------------------------------------------------------------

test("guía: grupo, invitar y primer gasto", () => {
  const sinNada = conCuenta();
  assert.deepEqual(pasosDeLaGuia(sinNada), { grupo: false, invito: false, gasto: false });
  const solo = conGrupo(sinNada, "pareja", []).estado;
  assert.deepEqual(pasosDeLaGuia(solo), { grupo: true, invito: false, gasto: false });
  assert.deepEqual(pasosDeLaGuia(solo, true), { grupo: true, invito: true, gasto: false });
  const conJuli = conGrupo(sinNada, "pareja", [["Juli", null]]).estado;
  assert.equal(pasosDeLaGuia(conJuli).invito, true);
  assert.equal(pasosDeLaGuia(conPerfil(conJuli, { tutorialVisto: true })).gasto, true);
});

test("la fecha de un gasto es la de Argentina, aunque en el servidor ya sea otro día", () => {
  assert.equal(formatearFecha("2026-12-29T01:30:00Z", "short"), "28 dic");
  assert.equal(formatearFecha("2026-12-29T03:00:00Z", "long"), "29 de diciembre");
});
