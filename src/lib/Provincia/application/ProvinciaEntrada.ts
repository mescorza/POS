import { ProvinciaCreateValues, ProvinciaInvalidError, ProvinciaRepository } from "../domain/ProvinciaRepository";

/** Largos máximos de las columnas de pos.provincia. */
export const MAX = { nombre: 100, saad: 8, saadDescripcion: 100 } as const;

export interface ProvinciaEntrada {
  nombre: string;
  regionId: number;
  saad: string;
  saadDescripcion: string;
}

const limpiar = (v: unknown) => (typeof v === "string" ? v : "").trim().replace(/\s+/g, " ");

function largo(valor: string, max: number, etiqueta: string) {
  if (valor.length > max) {
    throw new ProvinciaInvalidError(`${etiqueta} admite hasta ${max} caracteres (tiene ${valor.length})`);
  }
}

/**
 * Limpia y valida lo común al alta y a la edición: nombre, región y SAAD código
 * obligatorios; la región debe existir en pos.region; SAAD código en
 * mayúsculas; SAAD descripción = nombre si viene vacía.
 */
export async function normalizarEntrada(
  repository: ProvinciaRepository,
  input: ProvinciaEntrada
): Promise<ProvinciaCreateValues> {
  const nombre = limpiar(input.nombre);
  if (!nombre) throw new ProvinciaInvalidError("Nombre es obligatorio");
  largo(nombre, MAX.nombre, "Nombre");

  const regionId = Number(input.regionId);
  if (!Number.isInteger(regionId) || regionId <= 0) throw new ProvinciaInvalidError("Región es obligatoria");

  const saad = limpiar(input.saad).toUpperCase();
  if (!saad) throw new ProvinciaInvalidError("SAAD código es obligatorio");
  largo(saad, MAX.saad, "SAAD código");

  const saadDescripcion = limpiar(input.saadDescripcion) || nombre;
  largo(saadDescripcion, MAX.saadDescripcion, "SAAD descripción");

  if (!(await repository.regionExiste(regionId))) {
    throw new ProvinciaInvalidError(`La región ${regionId} no existe`);
  }

  return { nombre, regionId, saad, saadDescripcion };
}
