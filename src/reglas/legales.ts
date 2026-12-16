/**
 * Datos de quien responde por Convive, para los términos y la política de privacidad.
 *
 * Lo que está entre corchetes falta completar: mientras quede alguno, las páginas legales avisan
 * arriba que son un borrador. Los textos los tiene que revisar un abogado antes de abrir la app al
 * público.
 */
export const RESPONSABLE = {
  nombre: "[NOMBRE Y APELLIDO O RAZÓN SOCIAL]",
  cuit: "[CUIT]",
  domicilio: "[DOMICILIO]",
  mail: "[MAIL DE CONTACTO]",
};

/** Cambiarla cada vez que se modifique un texto legal. */
export const VIGENTE_DESDE = "15 de diciembre de 2026";

export const ES_BORRADOR = Object.values(RESPONSABLE).some((dato) => dato.startsWith("["));
