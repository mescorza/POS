import {
  ComunaInvalidError,
  ComunaDuplicadaError,
  ComunaListItem,
  ComunaNotFoundError,
  ComunaRepository,
} from "../domain/ComunaRepository";
import { ComunaEntrada, normalizarEntrada } from "./ComunaEntrada";

/**
 * Alta de una comuna. El código lo digita el usuario (único). Regla de
 * negocio: el código no puede existir ya (409) y el nombre no puede repetirse dentro de la misma ciudad (409, sin
 * distinguir mayúsculas). externalid queda sin valor.
 */
export class ComunaCreate {
  constructor(private readonly repository: ComunaRepository) {}

  async run(input: ComunaEntrada & { id: number }): Promise<ComunaListItem> {
    const id = Number(input.id);
    if (!Number.isInteger(id) || id <= 0 || id > 2147483647) {
      throw new ComunaInvalidError("Código es obligatorio (número entero positivo)");
    }
    const valores = await normalizarEntrada(this.repository, input);

    const yaExiste = await this.repository.getById(id);
    if (yaExiste) {
      throw new ComunaDuplicadaError(`El código ${id} ya existe (${yaExiste.nombre})`);
    }

    const existente = await this.repository.buscarPorNombreEnCiudad(valores.nombre, valores.ciudadId);
    if (existente) {
      throw new ComunaDuplicadaError(`La comuna "${existente.nombre}" ya existe en esa ciudad (código ${existente.id})`);
    }

    let creadoId: number;
    try {
      creadoId = await this.repository.create(id, valores);
    } catch (error) {
      // Otro usuario grabó el mismo código entre la verificación y el insert (PK).
      if ((error as { code?: string }).code === "23505") {
        throw new ComunaDuplicadaError(`El código ${id} ya existe`);
      }
      throw error;
    }
    const creada = await this.repository.getById(creadoId);
    if (!creada) throw new ComunaNotFoundError(creadoId);
    return creada;
  }
}
