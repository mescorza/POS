import {
  LocalidadInvalidError,
  LocalidadDuplicadaError,
  LocalidadListItem,
  LocalidadNotFoundError,
  LocalidadRepository,
} from "../domain/LocalidadRepository";
import { LocalidadEntrada, normalizarEntrada } from "./LocalidadEntrada";

/**
 * Alta de una localidad. El código lo digita el usuario (único). Regla de
 * negocio: el código no puede existir ya (409) y el nombre no puede repetirse dentro de la misma comuna (409, sin
 * distinguir mayúsculas). externalid queda sin valor.
 */
export class LocalidadCreate {
  constructor(private readonly repository: LocalidadRepository) {}

  async run(input: LocalidadEntrada & { id: number }): Promise<LocalidadListItem> {
    const id = Number(input.id);
    if (!Number.isInteger(id) || id <= 0 || id > 2147483647) {
      throw new LocalidadInvalidError("Código es obligatorio (número entero positivo)");
    }
    const valores = await normalizarEntrada(this.repository, input);

    const yaExiste = await this.repository.getById(id);
    if (yaExiste) {
      throw new LocalidadDuplicadaError(`El código ${id} ya existe (${yaExiste.nombre})`);
    }

    const existente = await this.repository.buscarPorNombreEnComuna(valores.nombre, valores.comunaId);
    if (existente) {
      throw new LocalidadDuplicadaError(`La localidad "${existente.nombre}" ya existe en esa comuna (código ${existente.id})`);
    }

    let creadoId: number;
    try {
      creadoId = await this.repository.create(id, valores);
    } catch (error) {
      // Otro usuario grabó el mismo código entre la verificación y el insert (PK).
      if ((error as { code?: string }).code === "23505") {
        throw new LocalidadDuplicadaError(`El código ${id} ya existe`);
      }
      throw error;
    }
    const creada = await this.repository.getById(creadoId);
    if (!creada) throw new LocalidadNotFoundError(creadoId);
    return creada;
  }
}
