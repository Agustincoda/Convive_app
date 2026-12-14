import { test } from "node:test";
import assert from "node:assert/strict";
import { formatearEntrada, formatearMonto, parsearMonto } from "./moneda.ts";

test("formatear montos en pesos y en dólares", () => {
  assert.equal(formatearMonto(1_200_000_00), "$ 1.200.000");
  assert.equal(formatearMonto(1_200_000_00, "USD"), "US$ 1.200.000");
  assert.equal(formatearMonto(1_500_50, "ARS", true), "$ 1.500,50");
  assert.equal(formatearMonto(0), "$ 0");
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
