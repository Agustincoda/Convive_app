"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Boton, Campo, Cargando, Encabezado, MensajeError, Pantalla, textoDeError } from "@/components/ui";
import { aplicar, useEstado } from "@/lib/datos/almacen";
import { crearCuenta, validarIngreso, type DatosIngreso } from "@/lib/datos/modelo";
import { CampoMonto } from "@/components/campo-monto";
import { ElegirIngreso } from "@/components/elegir-ingreso";
import { parsearMonto } from "@/lib/reparto";

/**
 * Alta de cuenta (simulada hasta que haya back) y perfil, todo de una vez.
 * Paso 0: con qué entra (Google o mail). Paso 1: nombre. Paso 2: ingreso y alias,
 * que después se usan en todos los grupos.
 */
export default function Empezar() {
  const estado = useEstado();
  const router = useRouter();
  const [paso, setPaso] = useState<0 | 1 | 2>(0);
  const [ingresoCon, setIngresoCon] = useState<DatosIngreso | null>(null);
  const [nombre, setNombre] = useState("");
  const [ingreso, setIngreso] = useState("");
  const [alias, setAlias] = useState("");
  const [error, setError] = useState("");
  const creando = useRef(false);

  // Si ya hay una cuenta en este dispositivo, no se crea otra: se entra a esa.
  const yaTieneCuenta = Boolean(estado?.usuario);
  const sesionAbierta = Boolean(estado?.sesionAbierta);
  useEffect(() => {
    // Recién creada, ya la mandamos al tutorial desde crear(): no pisar esa navegación.
    if (yaTieneCuenta && !creando.current) router.replace(sesionAbierta ? "/inicio" : "/ingresar");
  }, [yaTieneCuenta, sesionAbierta, router]);

  if (!estado || yaTieneCuenta) return <Cargando />;

  const ingresoCentavos = ingreso.trim() ? parsearMonto(ingreso) : null;

  function seguir(e: FormEvent) {
    e.preventDefault();
    if (!nombre.trim()) return setError("Contanos cómo te llamás.");
    setError("");
    setPaso(2);
  }

  function crear(e: FormEvent) {
    e.preventDefault();
    if (ingreso.trim() && ingresoCentavos === null) {
      return setError("Escribí el ingreso como un monto, por ejemplo 900.000.");
    }
    if (!ingresoCon) return setPaso(0);
    try {
      creando.current = true;
      aplicar((s, ent) => crearCuenta(s, { nombre, ingresoCentavos, alias, ...ingresoCon }, ent));
      router.replace("/tutorial");
    } catch (err) {
      creando.current = false;
      setError(textoDeError(err));
    }
  }

  function elegir(datos: DatosIngreso) {
    try {
      setIngresoCon(validarIngreso(datos));
      setError("");
      setPaso(1);
    } catch (err) {
      setError(textoDeError(err));
    }
  }

  if (paso === 0) {
    return (
      <Pantalla>
        <Encabezado volverA="/" titulo="Creá tu cuenta" bajada="Elegí cómo vas a entrar a Convive." />
        <ElegirIngreso alElegir={elegir} error={error} alCambiarForma={() => setError("")} />
      </Pantalla>
    );
  }

  if (paso === 1) {
    return (
      <Pantalla>
        <Encabezado titulo="¡Hola! Arranquemos" />
        <form onSubmit={seguir} className="flex flex-col gap-5">
          <Campo
            id="nombre"
            etiqueta="¿Cómo te llamás?"
            placeholder="Juli"
            autoComplete="given-name"
            value={nombre}
            onChange={(e) => setNombre(e.target.value)}
            maxLength={40}
            autoFocus
          />
          <MensajeError>{error}</MensajeError>
          <div className="flex flex-col gap-2">
            <Boton type="submit">Seguir</Boton>
            <Boton variante="suave" onClick={() => setPaso(0)}>
              ‹ Elegir otra forma de entrar
            </Boton>
          </div>
        </form>
      </Pantalla>
    );
  }

  return (
    <Pantalla>
      <Encabezado
        titulo={`Un gusto, ${nombre.trim()}`}
        bajada="Esto lo cargás una sola vez y se usa en todos tus grupos. Lo podés cambiar cuando quieras desde tu perfil."
      />
      <form onSubmit={crear} className="flex flex-col gap-5">
        <CampoMonto
          id="ingreso"
          etiqueta="¿Cuánto ganás por mes?"
          placeholder="900.000"
          valor={ingreso}
          alCambiar={setIngreso}
          autoFocus
          ayuda="Sirve para repartir según lo que gana cada uno; los demás ven solo el porcentaje. Si preferís, dejalo para después."
        />
        <Campo
          id="alias"
          etiqueta="Tu alias o CVU"
          placeholder="juli.casa.mp"
          autoComplete="off"
          value={alias}
          onChange={(e) => setAlias(e.target.value)}
          maxLength={60}
          ayuda="Para que te transfieran cuando les toca pasarte plata. Convive no mueve plata."
        />
        <MensajeError>{error}</MensajeError>
        <div className="flex flex-col gap-2">
          <Boton type="submit">Crear mi cuenta</Boton>
          <Boton variante="suave" onClick={() => setPaso(1)}>
            ‹ Cambiar mi nombre
          </Boton>
        </div>
      </form>
    </Pantalla>
  );
}
