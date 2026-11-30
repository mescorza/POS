import { ComunaCreateValues, ComunaInvalidError, ComunaRepository } from "../domain/ComunaRepository";

/** Largos máximos de las columnas de pos.comuna. */
export const MAX = { nombre: 100, saad: 8, saadDescripcion: 100 } as const;

export interface ComunaEntrada {
  nombre: string;
  ciudadId: number;
  saad: string;
  saadDescripcion: string;
}

const limpiar = (v: unknown) => (typeof v === "string" ? v : "").trim().replace(/\s+/g, " ");

function largo(valor: string, max: number, etiqueta: string) {
  if (valor.length > max) {
    throw new ComunaInvalidError(`${etiqueta} admite hasta ${max} caracteres (tiene ${valor.length})`);
  }
}

/**
 * Limpia y valida lo común al alta y a la edición: nombre, ciudad y SAAD código
 * obligatorios; la ciudad debe existir en pos.ciudad; SAAD código en
 * mayúsculas; SAAD descripción = nombre si viene vacía.
 */
export async function normalizarEntrada(
  repository: ComunaRepository,
  input: ComunaEntrada
): Promise<ComunaCreateValues> {
  const nombre = limpiar(input.nombre);
  if (!nombre) throw new ComunaInvalidError("Nombre es obligatorio");
  largo(nombre, MAX.nombre, "Nombre");

  const ciudadId = Number(input.ciudadId);
  if (!Number.isInteger(ciudadId) || ciudadId <= 0) throw new ComunaInvalidError("Ciudad es obligatoria");

  const saad = limpiar(input.saad).toUpperCase();
  if (!saad) throw new ComunaInvalidError("SAAD código es obligatorio");
  largo(saad, MAX.saad, "SAAD código");

  const saadDescripcion = limpiar(input.saadDescripcion) || nombre;
  largo(saadDescripcion, MAX.saadDescripcion, "SAAD descripción");

  if (!(await repository.ciudadExiste(ciudadId))) {
    throw new ComunaInvalidError(`La ciudad ${ciudadId} no existe`);
  }

  return { nombre, ciudadId, saad, saadDescripcion };
}
