import type { Metadata, Viewport } from "next";
import { Fraunces, Nunito } from "next/font/google";
import { Suspense } from "react";
import { BorrarDatosViejos, MantenerAlDia, ProveedorSesion } from "@/components/proveedor-sesion";
import { Cargando } from "@/components/ui";
import { leerSesion } from "@/lib/datos/sesion";
import "./globals.css";

const fraunces = Fraunces({
  variable: "--font-fraunces",
  subsets: ["latin"],
});

const nunito = Nunito({
  variable: "--font-nunito",
  subsets: ["latin"],
  // Sin pesos finitos: arrancamos en 400.
  weight: ["400", "600", "700", "800"],
});

export const metadata: Metadata = {
  title: "Convive",
  description:
    "Las cuentas claras de la casa, en pareja o con amigos. Cada uno pone lo que le toca, y siempre saben cómo están.",
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#fbf0f2" },
    { media: "(prefers-color-scheme: dark)", color: "#1a0f13" },
  ],
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="es-AR" className={`${fraunces.variable} ${nunito.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col">
        {/* Sin await: la pantalla no espera a la base. Quien necesita la sesión muestra «Cargando». */}
        <ProveedorSesion sesion={leerSesion()}>
          <Suspense fallback={null}>
            <BorrarDatosViejos />
            <MantenerAlDia />
          </Suspense>
          <Suspense fallback={<Cargando />}>{children}</Suspense>
        </ProveedorSesion>
      </body>
    </html>
  );
}
