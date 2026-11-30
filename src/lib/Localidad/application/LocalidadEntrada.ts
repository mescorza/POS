import { LocalidadCreateValues, LocalidadInvalidError, LocalidadRepository } from "../domain/LocalidadRepository";

/** Largos máximos de las columnas de pos.localidad. */
export const MAX = { nombre: 100, saad: 8, saadDescripcion: 100 } as const;

export interface LocalidadEntrada {
  nombre: string;
  comunaId: number;
  saad: string;
  saadDescripcion: string;
}

const limpiar = (v: unknown) => (typeof v === "string" ? v : "").trim().replace(/\s+/g, " ");

function largo(valor: string, max: number, etiqueta: string) {
  if (valor.length > max) {
    throw new LocalidadInvalidError(`${etiqueta} admite hasta ${max} caracteres (tiene ${valor.length})`);
  }
}

/**
 * Limpia y valida lo común al alta y a la edición: nombre, comuna y SAAD código
 * obligatorios; la comuna debe existir en pos.comuna; SAAD código en
 * mayúsculas; SAAD descripción = nombre si viene vacía.
 */
export async function normalizarEntrada(
  repository: LocalidadRepository,
  input: LocalidadEntrada
): Promise<LocalidadCreateValues> {
  const nombre = limpiar(input.nombre);
  if (!nombre) throw new LocalidadInvalidError("Nombre es obligatorio");
  largo(nombre, MAX.nombre, "Nombre");

  const comunaId = Number(input.comunaId);
  if (!Number.isInteger(comunaId) || comunaId <= 0) throw new LocalidadInvalidError("Comuna es obligatoria");

  const saad = limpiar(input.saad).toUpperCase();
  if (!saad) throw new LocalidadInvalidError("SAAD código es obligatorio");
  largo(saad, MAX.saad, "SAAD código");

  const saadDescripcion = limpiar(input.saadDescripcion) || nombre;
  largo(saadDescripcion, MAX.saadDescripcion, "SAAD descripción");

  if (!(await repository.comunaExiste(comunaId))) {
    throw new LocalidadInvalidError(`La comuna ${comunaId} no existe`);
  }

  return { nombre, comunaId, saad, saadDescripcion };
}
