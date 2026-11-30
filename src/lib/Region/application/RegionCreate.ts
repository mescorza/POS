import {
  RegionInvalidError,
  RegionDuplicadaError,
  RegionListItem,
  RegionNotFoundError,
  RegionRepository,
} from "../domain/RegionRepository";
import { normalizarEntrada, RegionEntrada } from "./RegionEntrada";

export type RegionCreateInput = RegionEntrada;

/**
 * Alta de una región. El código lo digita el usuario (único).
 * Regla de negocio: el código no puede existir ya (409) y el nombre no puede repetirse dentro del mismo país (409,
 * sin distinguir mayúsculas). Lo demás son límites técnicos de la tabla (ver
 * normalizarEntrada). externalid queda sin valor.
 */
export class RegionCreate {
  constructor(private readonly repository: RegionRepository) {}

  async run(input: RegionCreateInput & { id: number }): Promise<RegionListItem> {
    const id = Number(input.id);
    if (!Number.isInteger(id) || id <= 0 || id > 2147483647) {
      throw new RegionInvalidError("Código es obligatorio (número entero positivo)");
    }
    const valores = await normalizarEntrada(this.repository, input);

    const yaExiste = await this.repository.getById(id);
    if (yaExiste) {
      throw new RegionDuplicadaError(`El código ${id} ya existe (${yaExiste.nombre})`);
    }

    const existente = await this.repository.buscarPorNombreEnPais(valores.nombre, valores.paisId);
    if (existente) {
      throw new RegionDuplicadaError(
        `La región "${existente.nombre}" ya existe en ese país (código ${existente.id})`
      );
    }

    let creadoId: number;
    try {
      creadoId = await this.repository.create(id, valores);
    } catch (error) {
      // Otro usuario grabó el mismo código entre la verificación y el insert (PK).
      if ((error as { code?: string }).code === "23505") {
        throw new RegionDuplicadaError(`El código ${id} ya existe`);
      }
      throw error;
    }

    const creada = await this.repository.getById(creadoId);
    if (!creada) throw new RegionNotFoundError(creadoId);
    return creada;
  }
}
