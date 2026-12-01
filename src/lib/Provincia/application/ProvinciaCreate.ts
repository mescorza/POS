import {
  ProvinciaInvalidError,
  ProvinciaDuplicadaError,
  ProvinciaListItem,
  ProvinciaNotFoundError,
  ProvinciaRepository,
} from "../domain/ProvinciaRepository";
import { ProvinciaEntrada, normalizarEntrada } from "./ProvinciaEntrada";

/**
 * Alta de una provincia. El código lo digita el usuario (único). Regla de
 * negocio: el código no puede existir ya (409) y el nombre no puede repetirse dentro de la misma región (409, sin
 * distinguir mayúsculas). externalid queda sin valor.
 */
export class ProvinciaCreate {
  constructor(private readonly repository: ProvinciaRepository) {}

  async run(input: ProvinciaEntrada & { id: number }): Promise<ProvinciaListItem> {
    const id = Number(input.id);
    if (!Number.isInteger(id) || id <= 0 || id > 2147483647) {
      throw new ProvinciaInvalidError("Código es obligatorio (número entero positivo)");
    }
    const valores = await normalizarEntrada(this.repository, input);

    const yaExiste = await this.repository.getById(id);
    if (yaExiste) {
      throw new ProvinciaDuplicadaError(`El código ${id} ya existe (${yaExiste.nombre})`);
    }

    const existente = await this.repository.buscarPorNombreEnRegion(valores.nombre, valores.regionId);
    if (existente) {
      throw new ProvinciaDuplicadaError(`La provincia "${existente.nombre}" ya existe en esa región (código ${existente.id})`);
    }

    let creadoId: number;
    try {
      creadoId = await this.repository.create(id, valores);
    } catch (error) {
      // Otro usuario grabó el mismo código entre la verificación y el insert (PK).
      if ((error as { code?: string }).code === "23505") {
        throw new ProvinciaDuplicadaError(`El código ${id} ya existe`);
      }
      throw error;
    }
    const creada = await this.repository.getById(creadoId);
    if (!creada) throw new ProvinciaNotFoundError(creadoId);
    return creada;
  }
}
