/**
 * Ayuda para los tests de la base. Crean personas de prueba en el Supabase de tu compu
 * (nunca en el de internet), entran como ellas y al final las borran.
 */
import { execSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "../../src/lib/supabase/tipos.ts";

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

/**
 * Simula que compró Premium. Todavía nadie tiene permiso para cambiar el plan (llega en la
 * etapa de Premium), así que lo hace la base local con su usuario dueño.
 */
export function hacerPremium(p: Persona): void {
  if (!/^[0-9a-f-]{36}$/.test(p.id)) throw new Error("Id inválido.");
  execSync(
    `docker exec supabase_db_convive psql -U postgres -c "update public.perfiles set plan = 'premium' where id = '${p.id}'"`,
    { stdio: "ignore" },
  );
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
