import type { NextConfig } from "next";

const enDesarrollo = process.env.NODE_ENV === "development";

/**
 * Qué puede cargar la página. Si alguien lograra meter código ajeno, el navegador no lo dejaría
 * traer nada de otro sitio ni mandar datos afuera. Los scripts propios van con 'unsafe-inline'
 * porque Next arma parte de cada página por adelantado y no puede firmarlos uno por uno.
 */
const politicaDeContenido = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${enDesarrollo ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' blob: data:",
  "font-src 'self'",
  `connect-src 'self'${enDesarrollo ? " ws:" : ""}`,
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join("; ");

const encabezadosDeSeguridad = [
  { key: "Content-Security-Policy", value: politicaDeContenido },
  // Siempre por https, aunque escriban http.
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
  // Nadie puede mostrar Convive adentro de otra página para robar toques.
  { key: "X-Frame-Options", value: "DENY" },
  // El navegador no adivina tipos de archivo.
  { key: "X-Content-Type-Options", value: "nosniff" },
  // A otros sitios no les llega la dirección completa, que tiene el id o el código del grupo.
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  // La app no usa nada de esto.
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=()" },
];

const nextConfig: NextConfig = {
  poweredByHeader: false, // no contar con qué está hecho
  headers: async () => [{ source: "/(.*)", headers: encabezadosDeSeguridad }],
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
