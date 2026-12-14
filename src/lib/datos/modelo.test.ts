import { test } from "node:test";
import assert from "node:assert/strict";
import {
  ESTADO_INICIAL,
  actualizarPerfil,
  agregarIntegrante,
  borrarGasto,
  cargarGasto,
  crearCuenta,
  crearGrupo,
  faltaParaProporcional,
  gastosDe,
  integrantesDe,
  miIdEn,
  puedeCrearGrupo,
  repartoSugerido,
  avisarPago,
  avisosSinLeer,
  confirmarPago,
  estadoDeParte,
  gastoSaldado,
  cerrarSesion,
  comprarPremium,
  marcarTutorialVisto,
  haySesion,
  iniciarSesion,
  puedeVerHistorialCompleto,
  listaDeGastos,
  marcarAvisosLeidos,
  misAvisos,
  normalizar,
  pagosConfirmados,
  rechazarPago,
  type Entorno,
  type Estado,
} from "./modelo.ts";
import { cuentasConCadaUno } from "../reparto.ts";

const CON_GOOGLE = { ingresoCon: "google" as const, email: null };

function entornoDePrueba(): Entorno {
  let n = 0;
  let t = 0;
  return {
    nuevoId: () => `id${++n}`,
    ahora: () => new Date(Date.UTC(2026, 11, 10, 12, 0, t++)).toISOString(),
    nuevoCodigo: () => "ABC123",
  };
}

function conCuenta(entorno: Entorno, ingreso: number | null = 900_000_00): Estado {
  return crearCuenta(ESTADO_INICIAL, { ...CON_GOOGLE, nombre: "  Agus ", ingresoCentavos: ingreso, alias: "agus.mp" }, entorno);
}

test("crear cuenta: plan gratis y tutorial sin ver", () => {
  const e = conCuenta(entornoDePrueba());
  assert.equal(e.usuario?.nombre, "Agus");
  assert.equal(e.usuario?.plan, "gratis");
  assert.equal(e.usuario?.tutorialVisto, false);
  assert.throws(
    () => crearCuenta(e, { ...CON_GOOGLE, nombre: "Otro", ingresoCentavos: null, alias: "" }, entornoDePrueba()),
    /Ya hay una cuenta/,
  );
});

test("ingreso simulado: con mail, cerrar sesión y volver a entrar", () => {
  const ent = entornoDePrueba();
  const datos = { nombre: "Juli", ingresoCentavos: null, alias: "" };
  assert.throws(() => crearCuenta(ESTADO_INICIAL, { ...datos, ingresoCon: "mail", email: "juli" }, ent), /mail/);
  let e = crearCuenta(ESTADO_INICIAL, { ...datos, ingresoCon: "mail", email: " Juli@Mail.com " }, ent);
  assert.equal(e.usuario?.email, "juli@mail.com");
  assert.equal(haySesion(e), true);

  e = cerrarSesion(e);
  assert.equal(haySesion(e), false);
  assert.equal(e.usuario?.nombre, "Juli"); // los datos quedan
  assert.throws(() => iniciarSesion(e, { ingresoCon: "mail", email: "otra@mail.com" }), /No hay una cuenta con ese mail/);
  assert.throws(() => iniciarSesion(e, CON_GOOGLE), /se creó con mail/);
  e = iniciarSesion(e, { ingresoCon: "mail", email: "JULI@mail.com" });
  assert.equal(haySesion(e), true);

  assert.throws(() => iniciarSesion(ESTADO_INICIAL, CON_GOOGLE), /No hay ninguna cuenta/);
});

test("una cuenta guardada antes de la sesión queda con la sesión abierta", () => {
  const viejo = { version: 1 as const, usuario: { id: "u", nombre: "A", ingresoCentavos: null, alias: "", plan: "gratis" as const, tutorialVisto: false, creadoEn: "" } };
  const e = normalizar(viejo as never);
  assert.equal(haySesion(e), true);
  assert.equal(e.usuario?.ingresoCon, "google");
});

test("Premium: compra única que habilita más grupos e historial completo", () => {
  const ent = entornoDePrueba();
  let e = crearGrupo(conCuenta(ent), { nombre: "Casa", tipo: "pareja" }, ent).estado;
  assert.equal(puedeCrearGrupo(e), false);
  assert.equal(puedeVerHistorialCompleto(e), false);
  e = comprarPremium(e);
  assert.equal(e.usuario?.plan, "premium");
  assert.equal(puedeCrearGrupo(e), true);
  assert.equal(puedeVerHistorialCompleto(e), true);
  assert.throws(() => comprarPremium(e), /Ya tenés Premium/);
});

test("tutorial: arranca sin ver y queda marcado al terminarlo", () => {
  const e = conCuenta(entornoDePrueba());
  assert.equal(e.usuario?.tutorialVisto, false);
  assert.equal(marcarTutorialVisto(e).usuario?.tutorialVisto, true);
  assert.throws(() => marcarTutorialVisto(ESTADO_INICIAL), /cuenta/);
});

test("crear cuenta: valida nombre e ingreso", () => {
  const ent = entornoDePrueba();
  assert.throws(() => crearCuenta(ESTADO_INICIAL, { ...CON_GOOGLE, nombre: "  ", ingresoCentavos: null, alias: "" }, ent), /llamás/);
  assert.throws(() => crearCuenta(ESTADO_INICIAL, { ...CON_GOOGLE, nombre: "A", ingresoCentavos: 0, alias: "" }, ent), /ingreso/);
});

test("el grupo usa los datos del perfil y se actualizan si cambia el perfil", () => {
  const ent = entornoDePrueba();
  const { estado, grupo } = crearGrupo(conCuenta(ent), { nombre: "Casa", tipo: "pareja" }, ent);
  assert.equal(integrantesDe(estado, grupo)[0].alias, "agus.mp");
  const e2 = actualizarPerfil(estado, { nombre: "Agustín", ingresoCentavos: 1_000_000_00, alias: "nuevo.alias" });
  const yo = integrantesDe(e2, e2.grupos[0])[0];
  assert.equal(yo.nombre, "Agustín");
  assert.equal(yo.alias, "nuevo.alias");
  assert.equal(yo.ingresoCentavos, 1_000_000_00);
});

test("plan gratis: un solo grupo", () => {
  const ent = entornoDePrueba();
  const { estado } = crearGrupo(conCuenta(ent), { nombre: "Casa", tipo: "pareja" }, ent);
  assert.equal(puedeCrearGrupo(estado), false);
  assert.throws(() => crearGrupo(estado, { nombre: "Amigos", tipo: "grupo" }, ent), /Premium/);
  const premium: Estado = { ...estado, usuario: { ...estado.usuario!, plan: "premium" } };
  assert.equal(crearGrupo(premium, { nombre: "Amigos", tipo: "grupo" }, ent).estado.grupos.length, 2);
});

test("pareja y grupo admiten varios integrantes; sin nombres repetidos", () => {
  const ent = entornoDePrueba();
  let { estado, grupo } = crearGrupo(conCuenta(ent), { nombre: "Casa", tipo: "pareja" }, ent);
  estado = agregarIntegrante(estado, grupo.id, { nombre: "Juli", ingresoCentavos: 600_000_00, alias: "" }, ent);
  estado = agregarIntegrante(estado, grupo.id, { nombre: "Tomi", ingresoCentavos: null, alias: "" }, ent);
  assert.equal(estado.grupos[0].integrantes.length, 3);

  const ent2 = entornoDePrueba();
  ({ estado, grupo } = crearGrupo(conCuenta(ent2), { nombre: "Amigos", tipo: "grupo" }, ent2));
  for (const nombre of ["Ana", "Beto", "Caro"]) {
    estado = agregarIntegrante(estado, grupo.id, { nombre, ingresoCentavos: null, alias: "" }, ent2);
  }
  assert.equal(estado.grupos[0].integrantes.length, 4);
  assert.throws(
    () => agregarIntegrante(estado, grupo.id, { nombre: "ana", ingresoCentavos: null, alias: "" }, ent2),
    /Ya hay alguien/,
  );
});

test("reparto sugerido: pareja con ingresos → proporcional; grupo → mitad y mitad", () => {
  const ent = entornoDePrueba();
  let { estado, grupo } = crearGrupo(conCuenta(ent), { nombre: "Casa", tipo: "pareja" }, ent);
  assert.equal(repartoSugerido(estado, estado.grupos[0]), "igualitario"); // todavía sola
  estado = agregarIntegrante(estado, grupo.id, { nombre: "Juli", ingresoCentavos: 600_000_00, alias: "" }, ent);
  assert.equal(repartoSugerido(estado, estado.grupos[0]), "proporcional");

  const ent2 = entornoDePrueba();
  ({ estado, grupo } = crearGrupo(conCuenta(ent2), { nombre: "Amigos", tipo: "grupo" }, ent2));
  estado = agregarIntegrante(estado, grupo.id, { nombre: "Ana", ingresoCentavos: 500_000_00, alias: "" }, ent2);
  assert.equal(repartoSugerido(estado, estado.grupos[0]), "igualitario");
});

test("gasto de 150.000 en grupo de 3, mitad y mitad: 50.000 cada uno", () => {
  const ent = entornoDePrueba();
  let { estado, grupo } = crearGrupo(conCuenta(ent), { nombre: "Amigos", tipo: "grupo" }, ent);
  estado = agregarIntegrante(estado, grupo.id, { nombre: "Ana", ingresoCentavos: null, alias: "" }, ent);
  estado = agregarIntegrante(estado, grupo.id, { nombre: "Beto", ingresoCentavos: null, alias: "" }, ent);
  grupo = estado.grupos[0];
  const yo = miIdEn(estado, grupo)!;
  estado = cargarGasto(
    estado,
    grupo.id,
    { descripcion: "Asado", categoria: "Salidas", montoCentavos: 150_000_00, pagadoPor: yo, modo: "igualitario" },
    ent,
  );
  const [g] = gastosDe(estado, grupo.id);
  assert.deepEqual(Object.values(g.partes), [50_000_00, 50_000_00, 50_000_00]);
  const cuentas = cuentasConCadaUno(yo, gastosDe(estado, grupo.id));
  assert.deepEqual(Object.values(cuentas), [50_000_00, 50_000_00]);
});

test("proporcional exige el ingreso de todos", () => {
  const ent = entornoDePrueba();
  let { estado, grupo } = crearGrupo(conCuenta(ent), { nombre: "Casa", tipo: "pareja" }, ent);
  estado = agregarIntegrante(estado, grupo.id, { nombre: "Juli", ingresoCentavos: null, alias: "" }, ent);
  grupo = estado.grupos[0];
  assert.match(faltaParaProporcional(estado, grupo)!, /Juli/);
  assert.throws(() =>
    cargarGasto(
      estado,
      grupo.id,
      { descripcion: "Luz", categoria: "Servicios", montoCentavos: 10_000, pagadoPor: miIdEn(estado, grupo)!, modo: "proporcional" },
      ent,
    ),
  );
});

test("reparto a mano: los porcentajes tienen que sumar 100", () => {
  const ent = entornoDePrueba();
  let { estado, grupo } = crearGrupo(conCuenta(ent), { nombre: "Casa", tipo: "pareja" }, ent);
  estado = agregarIntegrante(estado, grupo.id, { nombre: "Juli", ingresoCentavos: null, alias: "" }, ent);
  grupo = estado.grupos[0];
  const [yo, juli] = grupo.integrantes.map((i) => i.id);
  const base = { descripcion: "Tele", categoria: "Casa", montoCentavos: 100_000_00, pagadoPor: yo, modo: "manual" as const };
  assert.throws(() => cargarGasto(estado, grupo.id, { ...base, porcentajes: { [yo]: 70, [juli]: 20 } }, ent), /100/);
  const e2 = cargarGasto(estado, grupo.id, { ...base, porcentajes: { [yo]: 70, [juli]: 30 } }, ent);
  assert.deepEqual(e2.gastos[0].partes, { [yo]: 70_000_00, [juli]: 30_000_00 });
});

test("si cambia el ingreso, los gastos viejos no se recalculan", () => {
  const ent = entornoDePrueba();
  let { estado, grupo } = crearGrupo(conCuenta(ent), { nombre: "Casa", tipo: "pareja" }, ent);
  estado = agregarIntegrante(estado, grupo.id, { nombre: "Juli", ingresoCentavos: 600_000_00, alias: "" }, ent);
  grupo = estado.grupos[0];
  const yo = miIdEn(estado, grupo)!;
  estado = cargarGasto(
    estado,
    grupo.id,
    { descripcion: "Alquiler", categoria: "Alquiler", montoCentavos: 100_000_00, pagadoPor: yo, modo: "proporcional" },
    ent,
  );
  const antes = estado.gastos[0].partes;
  estado = actualizarPerfil(estado, { nombre: "Agus", ingresoCentavos: 600_000_00, alias: "" });
  assert.deepEqual(estado.gastos[0].partes, antes);
  assert.equal(antes[yo], 60_000_00);
});

test("validaciones de gasto y borrado", () => {
  const ent = entornoDePrueba();
  const { estado, grupo } = crearGrupo(conCuenta(ent), { nombre: "Casa", tipo: "grupo" }, ent);
  const yo = miIdEn(estado, grupo)!;
  const base = { descripcion: "Súper", categoria: "Súper", montoCentavos: 1_000, pagadoPor: yo, modo: "igualitario" as const };
  assert.throws(() => cargarGasto(estado, grupo.id, { ...base, descripcion: " " }, ent), /en qué/);
  assert.throws(() => cargarGasto(estado, grupo.id, { ...base, montoCentavos: 0 }, ent), /mayor a cero/);
  assert.throws(() => cargarGasto(estado, grupo.id, { ...base, pagadoPor: "x" }, ent), /del grupo/);
  const e2 = cargarGasto(estado, grupo.id, base, ent);
  assert.equal(borrarGasto(e2, e2.gastos[0].id).gastos.length, 0);
});

// ---------------------------------------------------------------------------
// Saldar por gasto
// ---------------------------------------------------------------------------

/** Grupo de 3 (yo, Ana, Beto) con un asado de 150.000 que pagué yo. */
function asado() {
  const ent = entornoDePrueba();
  let { estado, grupo } = crearGrupo(conCuenta(ent), { nombre: "Amigos", tipo: "grupo" }, ent);
  estado = agregarIntegrante(estado, grupo.id, { nombre: "Ana", ingresoCentavos: null, alias: "ana.mp" }, ent);
  estado = agregarIntegrante(estado, grupo.id, { nombre: "Beto", ingresoCentavos: null, alias: "" }, ent);
  grupo = estado.grupos[0];
  const [yo, ana, beto] = grupo.integrantes.map((i) => i.id);
  estado = cargarGasto(
    estado,
    grupo.id,
    { descripcion: "Asado", categoria: "Salidas", montoCentavos: 150_000_00, pagadoPor: yo, modo: "igualitario" },
    ent,
  );
  return { ent, estado, grupo, yo, ana, beto, gastoId: estado.gastos[0].id };
}

test("saldar: Ana avisa, me llega el aviso, confirmo y baja el saldo", () => {
  const { ent, estado: e0, grupo, yo, ana, beto, gastoId } = asado();
  assert.equal(avisosSinLeer(e0), 0);

  let e = avisarPago(e0, gastoId, ana, ent);
  assert.equal(estadoDeParte(e, gastoId, ana), "avisado");
  assert.equal(avisosSinLeer(e), 1);
  assert.equal(misAvisos(e)[0].tipo, "pago_avisado");
  // Avisado todavía no descuenta: falta que confirme.
  assert.deepEqual(cuentasConCadaUno(yo, gastosDe(e, grupo.id), pagosConfirmados(e, grupo.id)), {
    [ana]: 50_000_00,
    [beto]: 50_000_00,
  });

  e = confirmarPago(e, gastoId, ana, yo, ent);
  assert.equal(estadoDeParte(e, gastoId, ana), "confirmado");
  assert.equal(avisosSinLeer(e), 0); // el aviso de Ana se cierra al confirmar
  assert.deepEqual(cuentasConCadaUno(yo, gastosDe(e, grupo.id), pagosConfirmados(e, grupo.id)), {
    [beto]: 50_000_00,
  });
  assert.equal(gastoSaldado(e, e.gastos[0]), false);

  // Beto me pagó en efectivo: confirmo sin aviso previo.
  e = confirmarPago(e, gastoId, beto, yo, ent);
  assert.equal(gastoSaldado(e, e.gastos[0]), true);
  assert.deepEqual(cuentasConCadaUno(yo, gastosDe(e, grupo.id), pagosConfirmados(e, grupo.id)), {});
});

test("lista: pendientes arriba y solo los últimos 10 saldados, por fecha en que se saldaron", () => {
  const { ent, estado: e0, grupo, yo, ana, beto } = asado();
  let e = e0;
  for (let i = 1; i <= 12; i++) {
    e = cargarGasto(
      e,
      grupo.id,
      { descripcion: `Gasto ${i}`, categoria: "Otros", montoCentavos: 3_000_00, pagadoPor: yo, modo: "igualitario" },
      ent,
    );
  }
  // Se saldan en orden inverso al que se cargaron: el «Gasto 1» es el último en saldarse.
  for (let i = 12; i >= 1; i--) {
    const id = e.gastos.find((g) => g.descripcion === `Gasto ${i}`)!.id;
    e = confirmarPago(e, id, ana, yo, ent);
    e = confirmarPago(e, id, beto, yo, ent);
  }
  const lista = listaDeGastos(e, grupo.id);
  assert.deepEqual(lista.pendientes.map((g) => g.descripcion), ["Asado"]);
  assert.equal(lista.saldados.length, 10);
  assert.equal(lista.saldadosSinMostrar, 2);
  assert.equal(lista.saldados[0].descripcion, "Gasto 1");
  assert.equal(lista.saldados[9].descripcion, "Gasto 10");
  // Los que no se muestran siguen guardados.
  assert.equal(gastosDe(e, grupo.id).length, 13);
});

test("saldar: «todavía no me llegó» vuelve a pendiente y le avisa a quien pagó", () => {
  const { ent, estado: e0, yo, ana, gastoId } = asado();
  let e = avisarPago(e0, gastoId, ana, ent);
  e = rechazarPago(e, gastoId, ana, yo, ent);
  assert.equal(estadoDeParte(e, gastoId, ana), "pendiente");
  const paraAna = e.avisos.filter((a) => a.para === ana);
  assert.equal(paraAna.at(-1)?.tipo, "pago_rechazado");
  // Puede volver a avisar.
  assert.equal(estadoDeParte(avisarPago(e, gastoId, ana, ent), gastoId, ana), "avisado");
});

test("saldar: cuando yo debo, aviso y me llega la confirmación", () => {
  const { ent, estado: e0, grupo, yo, ana } = asado();
  const e1 = cargarGasto(
    e0,
    grupo.id,
    { descripcion: "Bebida", categoria: "Salidas", montoCentavos: 30_000_00, pagadoPor: ana, modo: "igualitario" },
    ent,
  );
  const bebida = e1.gastos.find((g) => g.descripcion === "Bebida")!.id;
  let e = avisarPago(e1, bebida, yo, ent);
  assert.equal(avisosSinLeer(e), 0); // el aviso es para Ana, no para mí
  e = confirmarPago(e, bebida, yo, ana, ent);
  assert.equal(misAvisos(e)[0].tipo, "pago_confirmado");
  assert.equal(avisosSinLeer(e), 1);
  assert.equal(avisosSinLeer(marcarAvisosLeidos(e)), 0);
});

test("saldar: reglas", () => {
  const { ent, estado: e0, yo, ana, beto, gastoId } = asado();
  assert.throws(() => avisarPago(e0, gastoId, yo, ent), /lo pagaste vos/);
  assert.throws(() => confirmarPago(e0, gastoId, ana, beto, ent), /Solo quien pagó/);
  assert.throws(() => rechazarPago(e0, gastoId, ana, yo, ent), /No hay un pago avisado/);
  const e = avisarPago(e0, gastoId, ana, ent);
  assert.throws(() => avisarPago(e, gastoId, ana, ent), /Ya avisaste/);
  const e2 = confirmarPago(e, gastoId, ana, yo, ent);
  assert.throws(() => confirmarPago(e2, gastoId, ana, yo, ent), /ya está saldada/);
  assert.throws(() => avisarPago(e2, gastoId, ana, ent), /ya está saldada/);
});

test("un aviso que espera mi confirmación no se marca como leído solo", () => {
  const { ent, estado: e0, ana, gastoId } = asado();
  const e = marcarAvisosLeidos(avisarPago(e0, gastoId, ana, ent));
  assert.equal(avisosSinLeer(e), 1);
});

test("no se puede borrar un gasto con pagos", () => {
  const { ent, estado: e0, ana, gastoId } = asado();
  assert.throws(() => borrarGasto(avisarPago(e0, gastoId, ana, ent), gastoId), /no se puede borrar/);
});

test("normalizar completa estados guardados antes de los pagos", () => {
  const viejo = { version: 1 as const, usuario: null, grupos: [], gastos: [] };
  const e = normalizar(viejo);
  assert.deepEqual(e.pagos, []);
  assert.deepEqual(e.avisos, []);
});
