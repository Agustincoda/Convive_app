-- Qué textos se aceptan, revisado también en la base: alguien con su propia sesión puede
-- escribirle directo, sin pasar por la app.
--
-- La inyección de SQL no se evita acá: se evita porque todo llega como parámetro y ninguna
-- función arma consultas pegando texto. Esto corta otra cosa: caracteres invisibles o de control,
-- que sirven para hacerse pasar por otra persona o para dar vuelta el texto en pantalla.
-- La lista es la misma que usa limpiar() en src/reglas/modelo.ts.

alter table public.perfiles add constraint nombre_sin_invisibles
  check (nombre !~ '[\u0001-\u001F\u007F-\u009F\u00AD\u200B\u200E\u200F\u2028-\u202E\u2060-\u2069\uFEFF]');

alter table public.grupos add constraint nombre_sin_invisibles
  check (nombre !~ '[\u0001-\u001F\u007F-\u009F\u00AD\u200B\u200E\u200F\u2028-\u202E\u2060-\u2069\uFEFF]');

alter table public.gastos add constraint textos_sin_invisibles
  check (
    (descripcion || categoria) !~ '[\u0001-\u001F\u007F-\u009F\u00AD\u200B\u200E\u200F\u2028-\u202E\u2060-\u2069\uFEFF]'
  );

-- Un alias tiene de 6 a 20 letras, números, puntos o guiones; un CVU o CBU, 22 números.
-- Así nadie puede poner ahí un link o un mensaje para quien le va a transferir.
alter table public.perfiles add constraint alias_valido
  check (alias = '' or alias ~ '^([A-Za-z0-9.-]{6,20}|[0-9]{22})$');
