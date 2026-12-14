import type { Metadata, Viewport } from "next";
import { Fraunces, Nunito } from "next/font/google";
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
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
