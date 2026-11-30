import {
  ProvinciaDuplicadaError,
  ProvinciaInvalidError,
  ProvinciaListItem,
  ProvinciaNotFoundError,
  ProvinciaRepository,
} from "../domain/ProvinciaRepository";
import { ProvinciaEntrada, normalizarEntrada } from "./ProvinciaEntrada";

const mismo = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/**
 * Edición de una provincia. El código no se cambia (lo referencia pos.proveedor por
 * provincia_id) ni tampoco externalid. Mismas validaciones que
 * el alta, con dos diferencias:
 *  - el duplicado de nombre dentro de la región sólo se controla cuando el
 *    nombre o la región CAMBIAN (un registro existente nunca queda bloqueado);
 *  - la región sólo se puede cambiar si la provincia no tiene
 *    proveedores: de lo contrario quedarían colgando de otra región.
 */
export class ProvinciaEdit {
  constructor(private readonly repository: ProvinciaRepository) {}

  async run(id: number, input: ProvinciaEntrada): Promise<ProvinciaListItem> {
    const actual = await this.repository.getById(id);
    if (!actual) throw new ProvinciaNotFoundError(id);

    const valores = await normalizarEntrada(this.repository, input);

    const cambiaRegion = valores.regionId !== actual.regionId;
    if (cambiaRegion && actual.proveedores > 0) {
      throw new ProvinciaInvalidError(
        `No se puede cambiar la región de la provincia "${actual.nombre}": tiene ${actual.proveedores} proveedor${actual.proveedores === 1 ? "" : "es"} asociado${actual.proveedores === 1 ? "" : "s"} que quedarían con una región distinta a la de su provincia.`
      );
    }

    if (cambiaRegion || !mismo(valores.nombre, actual.nombre)) {
      const otra = await this.repository.buscarPorNombreEnRegion(valores.nombre, valores.regionId, id);
      if (otra) {
        throw new ProvinciaDuplicadaError(`La provincia "${otra.nombre}" ya existe en esa región (código ${otra.id})`);
      }
    }

    await this.repository.update(id, valores);

    const guardada = await this.repository.getById(id);
    if (!guardada) throw new ProvinciaNotFoundError(id);
    return guardada;
  }
}
