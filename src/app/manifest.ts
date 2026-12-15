import type { MetadataRoute } from "next";

/**
 * Los datos que pide el celular para instalar Convive: nombre, íconos, colores y que se abra a
 * pantalla completa. La APK también se arma con esto. Los íconos son los dos círculos del logo;
 * los «maskable» llevan fondo y margen porque Android los recorta en círculo o en cuadrado.
 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "Convive",
    short_name: "Convive",
    description: "Las cuentas claras de la casa, en pareja o con amigos.",
    lang: "es-AR",
    start_url: "/inicio",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#fbf0f2", // rubor
    theme_color: "#fbf0f2",
    categories: ["finance", "lifestyle"],
    icons: [
      { src: "/iconos/icono-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/iconos/icono-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/iconos/recortable-192.png", sizes: "192x192", type: "image/png", purpose: "maskable" },
      { src: "/iconos/recortable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
