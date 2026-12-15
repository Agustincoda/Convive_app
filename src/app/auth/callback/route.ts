import { cookies } from "next/headers";
import { NextResponse, type NextRequest } from "next/server";
import { esRutaDeInvitacion } from "@/lib/datos/modelo";
import { conectar } from "@/lib/supabase/servidor";

/**
 * Acá vuelve la persona después de elegir su cuenta de Google. Google no nos da la sesión:
 * nos da un código de un solo uso, que el servidor cambia por la sesión.
 * Si venía de una invitación, vuelve a ella; si no, a /inicio, que la lleva a completar el
 * perfil si le falta.
 */
export async function GET(pedido: NextRequest) {
  const galletas = await cookies();
  const despues = galletas.get("convive-despues-de-entrar")?.value;
  galletas.delete("convive-despues-de-entrar");

  const codigo = pedido.nextUrl.searchParams.get("code");
  if (codigo) {
    const supabase = await conectar();
    const { error } = await supabase.auth.exchangeCodeForSession(codigo);
    const destino = esRutaDeInvitacion(despues) ? despues : "/inicio";
    if (!error) return NextResponse.redirect(new URL(destino, pedido.url));
  }
  return NextResponse.redirect(new URL("/ingresar?error=google", pedido.url));
}
