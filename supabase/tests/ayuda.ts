/**
 * Ayuda para los tests de la base. Crean personas de prueba en el Supabase de tu compu
 * (nunca en el de internet), entran como ellas y al final las borran.
 */
import { execSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "../../src/back/supabase/tipos.ts";

interface Claves {
  API_URL: string;
  PUBLISHABLE_KEY: string;
  SECRET_KEY: string;
}

function leerClaves(): Claves {
  let salida: string;
  try {
    salida = execSync("npx supabase status --output json", { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
  } catch {
    throw new Error("La base local no está prendida. Abrí Docker Desktop y corré: npm run base");
  }
  const claves = JSON.parse(salida.slice(salida.indexOf("{"), salida.lastIndexOf("}") + 1)) as Claves;
  if (!/^http:\/\/(127\.0\.0\.1|localhost)[:/]/.test(claves.API_URL)) {
    throw new Error("Estos tests solo corren contra la base de tu compu.");
  }
  return claves;
}

const claves = leerClaves();
const sinGuardarSesion = { auth: { persistSession: false, autoRefreshToken: false } };

const admin = createClient<Database>(claves.API_URL, claves.SECRET_KEY, sinGuardarSesion);

/** El servidor de Convive con su clave secreta, como la usa Premium. */
export const servidor = admin;

/** Alguien que no entró a la app. */
export const visitante = () => createClient<Database>(claves.API_URL, claves.PUBLISHABLE_KEY, sinGuardarSesion);

export interface Persona {
  id: string;
  base: ReturnType<typeof visitante>;
}

const creadas: string[] = [];

/** Crea una cuenta de prueba y entra con ella. */
export async function nuevaPersona(): Promise<Persona> {
  const email = `prueba-${randomUUID()}@convive.test`;
  const password = randomUUID();
  const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true });
  if (error) throw error;
  creadas.push(data.user.id);
  const base = visitante();
  const entrada = await base.auth.signInWithPassword({ email, password });
  if (entrada.error) throw entrada.error;
  return { id: data.user.id, base };
}

export async function borrarPersonas(): Promise<void> {
  for (const id of creadas.splice(0)) await admin.auth.admin.deleteUser(id);
}

/** Crea una cuenta con perfil. El ingreso en centavos, o null si no lo cargó. */
export async function personaConPerfil(nombre: string, ingresoCentavos: number | null = null): Promise<Persona> {
  const p = await nuevaPersona();
  const { error } = await p.base
    .from("perfiles")
    .insert({ id: p.id, nombre, ingreso_centavos: ingresoCentavos, alias: `${nombre.toLowerCase()}.mp` });
  if (error) throw error;
  return p;
}

/** Le pone Premium a mano, para probar lo que habilita. La compra de verdad se prueba en premium.test.ts. */
export function hacerPremium(p: Persona): void {
  if (!/^[0-9a-f-]{36}$/.test(p.id)) throw new Error("Id inválido.");
  execSync(
    `docker exec supabase_db_convive psql -U postgres -c "update public.perfiles set plan = 'premium' where id = '${p.id}'"`,
    { stdio: "ignore" },
  );
}

/** Carga de una muchos gastos de $ 200 que pagó `pagador`, con $ 100 pendientes de `otro`. */
export function cargarMuchosGastos(grupo: string, pagador: Persona, otro: Persona, cantidad: number): void {
  for (const id of [grupo, pagador.id, otro.id]) if (!/^[0-9a-f-]{36}$/.test(id)) throw new Error("Id inválido.");
  const sql = `
    with nuevos as (
      insert into public.gastos (grupo_id, descripcion, categoria, monto_centavos, modo, pagado_por, cargado_por)
      select '${grupo}', 'Gasto ' || n, 'Otros', 20000, 'igualitario', '${pagador.id}', '${pagador.id}'
      from generate_series(1, ${Math.trunc(cantidad)}) n
      returning id
    )
    insert into public.partes (gasto_id, grupo_id, usuario_id, monto_centavos, estado, confirmada_en)
    select id, '${grupo}'::uuid, '${pagador.id}'::uuid, 10000, 'confirmada'::public.estado_parte, now() from nuevos
    union all
    select id, '${grupo}'::uuid, '${otro.id}'::uuid, 10000, 'pendiente'::public.estado_parte, null from nuevos;`;
  // La clave foránea de partes mira los gastos al final de la instrucción, cuando ya están.
  execSync("docker exec -i supabase_db_convive psql -U postgres -v ON_ERROR_STOP=1", {
    input: sql,
    stdio: ["pipe", "ignore", "inherit"],
  });
}

/** Borra lo que dejan los tests de Premium: compras sin dueño y arrepentimientos de prueba. */
export function limpiarPremium(): void {
  execSync("docker exec -i supabase_db_convive psql -U postgres -v ON_ERROR_STOP=1", {
    input: "delete from public.compras where usuario_id is null; delete from public.arrepentimientos where mail like '%@convive.test';",
    stdio: ["pipe", "ignore", "inherit"],
  });
}

/** Borra la cuenta, como si la persona la diera de baja. */
export async function borrarCuenta(p: Persona): Promise<void> {
  const { error } = await admin.auth.admin.deleteUser(p.id);
  if (error) throw error;
}

/** Cuenta los grupos con ese id mirando la base entera, sin permisos de por medio. */
export function existeGrupo(id: string): boolean {
  if (!/^[0-9a-f-]{36}$/.test(id)) throw new Error("Id inválido.");
  const salida = execSync(
    `docker exec supabase_db_convive psql -U postgres -At -c "select count(*) from public.grupos where id = '${id}'"`,
    { encoding: "utf8" },
  );
  return salida.trim() === "1";
}
