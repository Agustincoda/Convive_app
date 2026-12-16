import { test } from "node:test";
import assert from "node:assert/strict";
import { formatearEntrada, formatearMonto, parsearMonto, type Moneda } from "./moneda.ts";

/** formatearMonto separa el símbolo con un espacio que no se corta; acá se compara como se lee. */
const leer = (centavos: number, moneda?: Moneda, conDecimales?: boolean) =>
  formatearMonto(centavos, moneda, conDecimales).replace("\u00a0", " ");

test("formatear montos en pesos y en dólares", () => {
  assert.equal(leer(1_200_000_00), "$ 1.200.000");
  assert.equal(leer(1_200_000_00, "USD"), "US$ 1.200.000");
  assert.equal(leer(1_500_50, "ARS", true), "$ 1.500,50");
  assert.equal(leer(0), "$ 0");
});

test("los centavos se ven solo si hay: lo que se lee es lo que se transfiere", () => {
  assert.equal(leer(5_000_00), "$ 5.000");
  assert.equal(leer(5_000_01), "$ 5.000,01");
  assert.equal(leer(3_333_30), "$ 3.333,30");
  assert.equal(leer(40), "$ 0,40");
  assert.equal(leer(-1_50), "$ -1,50");
});

test("formato en vivo mientras se escribe", () => {
  assert.equal(formatearEntrada(""), "");
  assert.equal(formatearEntrada("1"), "1");
  assert.equal(formatearEntrada("1200"), "1.200");
  assert.equal(formatearEntrada("1200000"), "1.200.000");
  assert.equal(formatearEntrada("1.200.000"), "1.200.000"); // ya formateado: no cambia
  assert.equal(formatearEntrada("1.2000"), "12.000"); // al borrar o agregar un dígito se reacomoda
  assert.equal(formatearEntrada("1500,"), "1.500,");
  assert.equal(formatearEntrada("1500,505"), "1.500,50"); // máximo dos decimales
  assert.equal(formatearEntrada(",5"), "0,5");
  assert.equal(formatearEntrada("$ 1abc2"), "12");
  assert.equal(formatearEntrada("0007"), "7");
  assert.equal(formatearEntrada("1234567890123456"), "123.456.789.012"); // tope de dígitos
});

test("lo que se formatea en vivo se puede parsear", () => {
  for (const t of ["1", "1200000", "1500,5", "1500,50", "999999"]) {
    assert.notEqual(parsearMonto(formatearEntrada(t)), null, t);
  }
  assert.equal(parsearMonto(formatearEntrada("1200000")), 1_200_000_00);
  assert.equal(parsearMonto("US$ 1.000"), 1_000_00);
  assert.equal(parsearMonto(formatearEntrada("1500,")), 1_500_00);
  assert.equal(parsearMonto(","), null);
});
