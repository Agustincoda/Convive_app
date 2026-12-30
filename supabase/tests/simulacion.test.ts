/**
 * Un grupo de prueba de mentira: seis personas cargan, borran, avisan, confirman y cambian su
 * ingreso, todas a la vez y al azar. Al final, las cuentas que ve cada una tienen que coincidir con
 * las que ven las demás. Si falla, la semilla del mensaje repite las mismas elecciones.
 */
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { leerGastos } from "../../src/back/lecturas/gastos.ts";
import {
  calcularPartes,
  estadoDeParte,
  partesAPasar,
  type Estado,
  type Grupo,
  type TipoReparto,
} from "../../src/reglas/modelo.ts";
import { cuentasConCadaUno } from "../../src/reglas/reparto.ts";
import { borrarPersonas, existeGrupo, personaConPerfil, type Persona } from "./ayuda.ts";

const RONDAS = 25;
const NOMBRES = ["Ana", "Beto", "Caro", "Dani", "Eli", "Fede"];

/** Lo que la base puede contestar cuando dos personas se cruzan. Cualquier otro error es una falla. */
const ESPERADOS = [
  "partes_invalidas", "sin_parte", "ya_avisada", "ya_saldada", "sin_aviso", "no_existe", "tiene_pagos",
  "reparto_no_coincide", // alguien cambió su ingreso entre que se calculó y se cargó
];

let gente: Persona[];
before(async () => {
  gente = await Promise.all(NOMBRES.map((n, i) => personaConPerfil(n, (i + 1) * 333_333_33)));
});
after(borrarPersonas);

/** Números al azar que se pueden repetir (mulberry32). */
function azarCon(semilla: number) {
  let a = semilla;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** El grupo como lo ve esa persona, con los porcentajes de la base. */
async function verGrupo(p: Persona, id: string): Promise<Grupo> {
  const { data, error } = await p.base.rpc("integrantes_de_mis_grupos");
  assert.equal(error, null);
  return {
    id, nombre: "Casa", tipo: "pareja", codigo: "", anfitrion: null, creadoPor: null, creadoEn: "", seFueron: [], saldadosOcultos: 0,
    integrantes: data!
      .filter((i) => i.grupo_id === id && i.activo)
      .map((i) => ({
        id: i.usuario_id, nombre: i.nombre, alias: i.alias, tieneIngreso: i.tiene_ingreso, porcentaje: i.porcentaje,
      })),
  };
}

test("seis personas a la vez: todas ven las mismas cuentas y al final pueden quedar a mano", async (t) => {
  const semilla = Math.floor(Math.random() * 1e9);
  t.diagnostic(`semilla ${semilla}`);
  const azar = azarCon(semilla);
  const entero = (max: number) => Math.floor(azar() * max);
  const uno = <T>(lista: T[]): T => lista[entero(lista.length)];

  const { data: id, error } = await gente[0].base.rpc("crear_grupo", { p_nombre: "Casa", p_tipo: "pareja" });
  assert.equal(error, null);
  const { data: fila } = await gente[0].base.from("grupos").select("codigo").eq("id", id!).single();
  const uniones = await Promise.all(gente.slice(1).map((p) => p.base.rpc("unirse_a_grupo", { p_codigo: fila!.codigo })));
  for (const u of uniones) assert.equal(u.error, null);

  const hechas: Record<string, number> = {};
  const cruces: Record<string, number> = {};

  async function algo(p: Persona, dado: number, monto: number, modo: TipoReparto, pagador: Persona, cual: number) {
    let accion: string;
    let r: { error: { message: string } | null };
    if (dado < 0.4) {
      accion = "cargar";
      const grupo = await verGrupo(p, id!);
      const manual = Object.fromEntries(grupo.integrantes.map((i, n) => [i.id, [33.3, 33.3, 33.4, 0, 0, 0][n]]));
      r = await p.base.rpc("cargar_gasto", {
        p_grupo: id!, p_descripcion: `Gasto de ${monto}`, p_categoria: "Otros", p_monto: monto,
        p_pagado_por: pagador.id, p_modo: modo, p_partes: calcularPartes(grupo, monto, modo, manual),
      });
    } else if (dado < 0.45) {
      accion = "cambiar ingreso";
      r = await p.base.from("perfiles").update({ ingreso_centavos: monto }).eq("id", p.id);
    } else {
      const { gastos } = await leerGastos(p.base);
      if (gastos.length === 0) return;
      const gasto = gastos[cual % gastos.length];
      if (dado < 0.7) {
        accion = "avisar";
        r = await p.base.rpc("avisar_pago", { p_gasto: gasto.id });
      } else {
        const quienPago = gente.find((x) => x.id === gasto.pagadoPor)!;
        const quienCargo = gente.find((x) => x.id === gasto.cargadoPor)!;
        const de = p.id === quienPago.id ? pagador.id : p.id;
        if (dado < 0.85) {
          accion = "confirmar";
          r = await quienPago.base.rpc("confirmar_pago", { p_gasto: gasto.id, p_de: de });
        } else if (dado < 0.92) {
          accion = "rechazar";
          r = await quienPago.base.rpc("rechazar_pago", { p_gasto: gasto.id, p_de: de });
        } else {
          accion = "borrar";
          r = await quienCargo.base.rpc("borrar_gasto", { p_gasto: gasto.id });
        }
      }
    }
    if (!r.error) hechas[accion] = (hechas[accion] ?? 0) + 1;
    else {
      assert.ok(ESPERADOS.includes(r.error.message), `${accion}: ${r.error.message} (semilla ${semilla})`);
      cruces[r.error.message] = (cruces[r.error.message] ?? 0) + 1;
    }
  }

  for (let i = 0; i < RONDAS; i++) {
    await Promise.all(
      gente.map((p) =>
        algo(p, azar(), 1 + entero(50_000_000), uno<TipoReparto>(["proporcional", "igualitario", "manual"]), uno(gente), entero(1000)),
      ),
    );
  }
  t.diagnostic(`hechas ${JSON.stringify(hechas)}; rechazadas ${JSON.stringify(cruces)}`);
  assert.ok((hechas.cargar ?? 0) > 10, "se cargaron gastos");

  /** Cada persona lee lo suyo: tienen que leer lo mismo, y lo que A espera de B es lo que B le tiene que pasar. */
  async function comprobar(): Promise<Estado> {
    const lecturas = await Promise.all(gente.map((p) => leerGastos(p.base)));
    for (const l of lecturas) assert.deepEqual(l, lecturas[0]);
    const { gastos, pagos } = lecturas[0];
    for (const g of gastos) {
      assert.equal(Object.values(g.partes).reduce((s, v) => s + v, 0), g.montoCentavos, "las partes suman el total");
    }
    const confirmados = pagos.filter((p) => p.estado === "confirmado");
    const cuentas = Object.fromEntries(gente.map((p) => [p.id, cuentasConCadaUno(p.id, gastos, confirmados)]));
    for (const a of gente) {
      for (const b of gente) {
        assert.equal((cuentas[a.id][b.id] ?? 0) + (cuentas[b.id][a.id] ?? 0), 0, `no coinciden (semilla ${semilla})`);
      }
    }
    return { usuario: null, grupos: [], gastos, pagos };
  }

  // Todos pagan lo que falta y se vuelve a mirar: nadie tiene que quedar con saldo.
  const estado = await comprobar();
  for (const g of estado.gastos) {
    const pagador = gente.find((p) => p.id === g.pagadoPor)!;
    await Promise.all(
      partesAPasar(g)
        .filter((x) => estadoDeParte(estado, g.id, x.de) !== "confirmado")
        .map(async (x) => {
          const r = await pagador.base.rpc("confirmar_pago", { p_gasto: g.id, p_de: x.de });
          assert.equal(r.error, null);
        }),
    );
  }
  const final = await comprobar();
  for (const p of gente) {
    const confirmados = final.pagos.filter((x) => x.estado === "confirmado");
    assert.deepEqual(cuentasConCadaUno(p.id, final.gastos, confirmados), {});
  }

  // A mano, se pueden ir todos a la vez, y el grupo vacío desaparece.
  const salidas = await Promise.all(gente.map((p) => p.base.rpc("salir_de_grupo", { p_grupo: id! })));
  for (const s of salidas) assert.equal(s.error, null);
  assert.equal(existeGrupo(id!), false);
});
