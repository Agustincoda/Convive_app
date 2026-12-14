import { test } from "node:test";
import assert from "node:assert/strict";
import {
  modoPorDefecto,
  cuentasConCadaUno,
  parsearMonto,
  validarMiembros,
  pesosDelModo,
  porcentajes,
  repartir,
  saldos,
  transferenciasParaSaldar,
  type Gasto,
} from "./reparto.ts";

test("proporcional: el caso del documento (900.000 vs 600.000, gastos de 1.000.000)", () => {
  const pesos = pesosDelModo({ tipo: "proporcional", ingresos: { lucia: 900_000, nico: 600_000 } });
  const partes = repartir(1_000_000_00, pesos);
  assert.deepEqual(partes, { lucia: 600_000_00, nico: 400_000_00 });
  // Quien gana menos pone el 67 % de su ingreso en vez del 83 % (mitad y mitad).
  assert.equal(Math.round((partes.nico / 100 / 600_000) * 100), 67);
});

test("igualitario: mitad y mitad", () => {
  const partes = repartir(10_000, pesosDelModo({ tipo: "igualitario", miembros: ["a", "b"] }));
  assert.deepEqual(partes, { a: 5_000, b: 5_000 });
});

test("manual: porcentajes a mano", () => {
  const partes = repartir(10_000, pesosDelModo({ tipo: "manual", porcentajes: { a: 70, b: 30 } }));
  assert.deepEqual(partes, { a: 7_000, b: 3_000 });
});

test("las partes siempre suman el monto exacto, aunque no divida justo", () => {
  for (const monto of [1, 7, 100, 333, 1_000_01, 99_999_99]) {
    const partes = repartir(monto, { a: 1, b: 1, c: 1 });
    assert.equal(Object.values(partes).reduce((s, p) => s + p, 0), monto);
  }
  const p = repartir(101, { a: 1, b: 1 });
  assert.equal(p.a + p.b, 101);
});

test("rechaza entradas inválidas", () => {
  assert.throws(() => repartir(10.5, { a: 1 }));
  assert.throws(() => repartir(-1, { a: 1 }));
  assert.throws(() => repartir(100, {}));
  assert.throws(() => repartir(100, { a: 0, b: 0 }));
});

test("porcentajes para mostrar", () => {
  assert.deepEqual(porcentajes({ a: 900, b: 600 }), { a: 60, b: 40 });
});

test("saldo en pareja: quien pagó de más recibe", () => {
  const ingresos = { lucia: 900_000, nico: 600_000 };
  const alquiler: Gasto = {
    id: "g1",
    montoCentavos: 500_000_00,
    pagadoPor: "lucia",
    partes: repartir(500_000_00, ingresos),
  };
  const super_: Gasto = {
    id: "g2",
    montoCentavos: 50_000_00,
    pagadoPor: "nico",
    partes: repartir(50_000_00, ingresos),
  };
  const s = saldos(["lucia", "nico"], [alquiler, super_]);
  // Lucía pagó 500.000 y le tocaban 330.000 → le tienen que pasar 170.000.
  assert.equal(s.lucia, 170_000_00);
  assert.equal(s.nico, -170_000_00);
  assert.deepEqual(transferenciasParaSaldar(s), [
    { de: "nico", para: "lucia", montoCentavos: 170_000_00 },
  ]);
});

test("un pago confirmado deja el saldo en cero", () => {
  const g: Gasto = { id: "g", montoCentavos: 10_000, pagadoPor: "a", partes: { a: 5_000, b: 5_000 } };
  const s = saldos(["a", "b"], [g], [{ de: "b", para: "a", montoCentavos: 5_000 }]);
  assert.deepEqual(s, { a: 0, b: 0 });
  assert.deepEqual(transferenciasParaSaldar(s), []);
});

test("saldo con un miembro ajeno al hogar falla", () => {
  const g: Gasto = { id: "g", montoCentavos: 100, pagadoPor: "x", partes: { a: 100 } };
  assert.throws(() => saldos(["a", "b"], [g]));
});

test("salidas con más gente: transferencias mínimas", () => {
  const t = transferenciasParaSaldar({ a: 3_000, b: -1_000, c: -2_000 });
  assert.deepEqual(t, [
    { de: "c", para: "a", montoCentavos: 2_000 },
    { de: "b", para: "a", montoCentavos: 1_000 },
  ]);
});

test("pareja: por defecto reparte según ingresos si los dos lo cargaron", () => {
  assert.deepEqual(modoPorDefecto("pareja", ["a", "b"], { a: 900, b: 600 }), {
    tipo: "proporcional",
    ingresos: { a: 900, b: 600 },
  });
});

test("pareja sin ingresos cargados, o todavía sola: mitad y mitad", () => {
  assert.deepEqual(modoPorDefecto("pareja", ["a", "b"], { a: 900 }), {
    tipo: "igualitario",
    miembros: ["a", "b"],
  });
  assert.deepEqual(modoPorDefecto("pareja", ["a"]), { tipo: "igualitario", miembros: ["a"] });
});

test("pareja de tres con ingresos: por defecto según lo que gana cada uno", () => {
  assert.deepEqual(modoPorDefecto("pareja", ["a", "b", "c"], { a: 1, b: 2, c: 3 }), {
    tipo: "proporcional",
    ingresos: { a: 1, b: 2, c: 3 },
  });
  assert.equal(modoPorDefecto("pareja", ["a", "b", "c"], { a: 1, b: 2 }).tipo, "igualitario");
});

test("grupo: por defecto mitad y mitad entre todos, aunque haya ingresos", () => {
  assert.deepEqual(modoPorDefecto("grupo", ["a", "b", "c"], { a: 1, b: 2, c: 3 }), {
    tipo: "igualitario",
    miembros: ["a", "b", "c"],
  });
});

test("pareja y grupo pueden ser de varios; sin vacíos ni repetidos", () => {
  assert.doesNotThrow(() => validarMiembros("pareja", ["a", "b", "c"]));
  assert.doesNotThrow(() => validarMiembros("grupo", ["a", "b", "c", "d", "e"]));
  assert.throws(() => validarMiembros("grupo", []));
  assert.throws(() => validarMiembros("grupo", ["a", "a"]));
});

test("grupo de amigos: asado de 4 con dos que pagaron", () => {
  const miembros = ["ana", "beto", "caro", "dani"];
  const pesos = pesosDelModo(modoPorDefecto("grupo", miembros));
  const carne: Gasto = { id: "c", montoCentavos: 60_000_00, pagadoPor: "ana", partes: repartir(60_000_00, pesos) };
  const bebida: Gasto = { id: "b", montoCentavos: 20_000_00, pagadoPor: "beto", partes: repartir(20_000_00, pesos) };
  const s = saldos(miembros, [carne, bebida]);
  // Total 80.000 → 20.000 cada uno.
  assert.deepEqual(s, { ana: 40_000_00, beto: 0, caro: -20_000_00, dani: -20_000_00 });
  assert.deepEqual(transferenciasParaSaldar(s), [
    { de: "caro", para: "ana", montoCentavos: 20_000_00 },
    { de: "dani", para: "ana", montoCentavos: 20_000_00 },
  ]);
});

test("cuentas con cada uno: grupo de 3, gasto de 150.000 mitad y mitad", () => {
  const partes = repartir(150_000_00, pesosDelModo({ tipo: "igualitario", miembros: ["yo", "ana", "beto"] }));
  assert.deepEqual(partes, { yo: 50_000_00, ana: 50_000_00, beto: 50_000_00 });
  const g: Gasto = { id: "g", montoCentavos: 150_000_00, pagadoPor: "yo", partes };
  assert.deepEqual(cuentasConCadaUno("yo", [g]), { ana: 50_000_00, beto: 50_000_00 });
  assert.deepEqual(cuentasConCadaUno("ana", [g]), { yo: -50_000_00 });
});

test("cuentas con cada uno: se compensa entre las mismas dos personas y descuenta pagos", () => {
  const g1: Gasto = { id: "1", montoCentavos: 10_000, pagadoPor: "yo", partes: { yo: 5_000, ana: 5_000 } };
  const g2: Gasto = { id: "2", montoCentavos: 4_000, pagadoPor: "ana", partes: { yo: 2_000, ana: 2_000 } };
  assert.deepEqual(cuentasConCadaUno("yo", [g1, g2]), { ana: 3_000 });
  assert.deepEqual(cuentasConCadaUno("yo", [g1, g2], [{ de: "ana", para: "yo", montoCentavos: 3_000 }]), {});
});

test("parsear montos en formato argentino", () => {
  assert.equal(parsearMonto("150000"), 150_000_00);
  assert.equal(parsearMonto("150.000"), 150_000_00);
  assert.equal(parsearMonto("$ 150.000"), 150_000_00);
  assert.equal(parsearMonto("150.000,50"), 150_000_50);
  assert.equal(parsearMonto("1500,5"), 1_500_50);
  assert.equal(parsearMonto(""), null);
  assert.equal(parsearMonto("abc"), null);
  assert.equal(parsearMonto("1.50"), null);
  assert.equal(parsearMonto("-100"), null);
});
