import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { configuracion, cookiesDeSesion } from "@/back/supabase/configuracion";

/**
 * Corre antes de cada pantalla (como un filtro de servlets en Java). Solo mantiene viva la
 * sesión: si venció, la renueva y guarda las cookies nuevas. No decide permisos; de eso se
 * ocupa la base.
 */
export async function proxy(pedido: NextRequest) {
  let respuesta = NextResponse.next({ request: pedido });
  const { url, clavePublica } = configuracion();

  const supabase = createServerClient(url, clavePublica, {
    cookieOptions: cookiesDeSesion,
    cookies: {
      getAll: () => pedido.cookies.getAll(),
      setAll: (nuevas, encabezados) => {
        // Las ve esta misma pantalla…
        for (const { name, value } of nuevas) pedido.cookies.set(name, value);
        respuesta = NextResponse.next({ request: pedido });
        // …y las guarda el navegador para la próxima.
        for (const { name, value, options } of nuevas) respuesta.cookies.set(name, value, options);
        for (const [clave, valor] of Object.entries(encabezados)) respuesta.headers.set(clave, valor);
      },
    },
  });

  await supabase.auth.getClaims();
  return respuesta;
}

export const config = {
  // Todo menos los archivos estáticos (incluidos los que pide el celular para instalar la app)
  // y los avisos de Mercado Pago, que no vienen de una persona con sesión.
  matcher: ["/((?!_next/static|_next/image|\\.well-known|api/mercadopago|.*\\.(?:svg|png|jpg|jpeg|webp|ico|webmanifest)$).*)"],
};
