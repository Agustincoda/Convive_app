# Seguridad

La idea de base: **a lo que llega del navegador no se le cree**. Cualquiera puede llamar al servidor o a la base sin pasar por las pantallas, así que cada control se repite del lado que no se puede tocar.

## Qué se cuida y cómo

| Riesgo | Qué lo evita | Dónde |
|---|---|---|
| Inyección SQL | Los datos viajan como parámetros y nunca se arman consultas pegando texto | `supabase/migrations/` |
| Código malicioso en un nombre (XSS) | React muestra los textos como texto. `dangerouslySetInnerHTML` se usa una sola vez, con un texto fijo (`src/front/interruptor-tema.tsx`) | `src/app/`, `src/front/` |
| Ver datos de otro grupo | Permisos por fila (RLS) en la base | `supabase/migrations/` |
| Ver el ingreso de otra persona | La base entrega el porcentaje, no el ingreso | `integrantes_de_mis_grupos` |
| Activar Premium sin pagar | Lo activa solo el servidor, con firma, consulta a Mercado Pago y monto correctos | `src/back/premium/avisos.ts` |
| Cambiar el precio | Sale de la configuración del servidor | `src/back/acciones/premium.ts` |
| Cobrar dos veces el mismo aviso | El número de pago es único | `aprobar_compra` |
| Hacerse pasar por otro con letras invisibles | Se limpian en la app y se rechazan en la base | `limpiar()` y `textos_seguros.sql` |
| Poner un link donde va el alias | Solo se acepta la forma de un alias, CBU o CVU | `validarPerfil` y `textos_seguros.sql` |
| Mostrar Convive dentro de otra página, o mandar datos a otro sitio | Encabezados de seguridad | `next.config.ts` |
| Filtrar una clave | Van en variables de entorno y `.env.local` no se sube | `.gitignore` |

### Sobre la inyección SQL

Un nombre como `'; drop table perfiles; --` **se acepta y se guarda tal cual**. No hace falta prohibir comillas: la base lo recibe como dato, no como parte de una orden. Es lo mismo que usar `PreparedStatement` en Java. Prohibir caracteres daría una seguridad falsa y dejaría afuera nombres reales, como O'Brien.

`supabase/tests/seguridad.test.ts` manda ocho ataques clásicos por el nombre, los gastos y los códigos, y comprueba que no cambie nada más.

## Las claves

| Variable | ¿Secreta? |
|---|---|
| `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY` | No, pero se leen solo en el servidor |
| `PREMIUM_PRECIO_CENTAVOS`, `URL_DEL_SITIO` | No |
| `GOOGLE_CLIENT_SECRET` | **Sí** |
| `SUPABASE_SECRET_KEY` | **Sí** |
| `MERCADOPAGO_ACCESS_TOKEN`, `MERCADOPAGO_WEBHOOK_SECRET` | **Sí** |

- En tu compu van en `.env.local`; en internet, en los paneles de Vercel y Supabase.
- Nunca en el código, en un chat, en una captura ni con `NEXT_PUBLIC_` adelante: eso las manda al navegador.
- Si una se filtra, borrarla del código no alcanza, porque queda en el historial. Hay que generar otra en el panel y anular la vieja.

## Al agregar código

1. En un archivo con `"use server"`, revisar la sesión y validar lo que llega, aunque la pantalla ya lo haya hecho.
2. No recibir de la pantalla quién es la persona, su plan ni un precio.
3. Tabla nueva: activar RLS, quitar los permisos por defecto y dar solo los necesarios.
4. Función nueva en la base: `set search_path = ''`, quitar el permiso de `public` y elegir quién la ejecuta.
5. Usar `con-clave-secreta.ts` solo para Premium.
6. Escribir un test que intente lo prohibido.
7. No mostrar errores técnicos ni escribir datos personales en los registros.

## Antes de publicar

```bash
npm run lint
npm test
npm run test:base
npm audit
```

## Lo que falta

- Límite propio de intentos por persona, por ejemplo al probar códigos de invitación. Hoy quedan los límites generales de Supabase y Vercel.
- Cambiar el código de invitación de un grupo si se filtró.
- Borrar la cuenta desde el perfil. Por ahora se pide por mail.
- Anular los scripts sin firma (`'unsafe-inline'`): Next arma parte de cada página por adelantado y no los puede firmar uno por uno.
- Verificación en dos pasos en las cuentas de GitHub, Vercel, Supabase y Mercado Pago de quienes administran.
- Copias de seguridad: revisar qué incluye el plan de Supabase antes de tener usuarios reales.

## Avisar de un problema

No abras un *issue* público: usá **Security → Report a vulnerability** en GitHub, si está activado, o escribile en privado a quien mantiene el repo.
