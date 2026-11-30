import {
  LocalidadDuplicadaError,
  LocalidadInvalidError,
  LocalidadListItem,
  LocalidadNotFoundError,
  LocalidadRepository,
} from "../domain/LocalidadRepository";
import { LocalidadEntrada, normalizarEntrada } from "./LocalidadEntrada";

const mismo = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/**
 * Edición de una localidad. El código no se cambia (lo referencia pos.proveedor por
 * localidad_id) ni tampoco externalid. Mismas validaciones que
 * el alta, con dos diferencias:
 *  - el duplicado de nombre dentro de la comuna sólo se controla cuando el
 *    nombre o la comuna CAMBIAN (un registro existente nunca queda bloqueado);
 *  - la comuna sólo se puede cambiar si la localidad no tiene
 *    proveedores: de lo contrario quedarían colgando de otra comuna.
 */
export class LocalidadEdit {
  constructor(private readonly repository: LocalidadRepository) {}

  async run(id: number, input: LocalidadEntrada): Promise<LocalidadListItem> {
    const actual = await this.repository.getById(id);
    if (!actual) throw new LocalidadNotFoundError(id);

    const valores = await normalizarEntrada(this.repository, input);

    const cambiaComuna = valores.comunaId !== actual.comunaId;
    if (cambiaComuna && actual.proveedores > 0) {
      throw new LocalidadInvalidError(
        `No se puede cambiar la comuna de la localidad "${actual.nombre}": tiene ${actual.proveedores} proveedor${actual.proveedores === 1 ? "" : "es"} asociado${actual.proveedores === 1 ? "" : "s"} que quedarían con una comuna distinta a la de su localidad.`
      );
    }

    if (cambiaComuna || !mismo(valores.nombre, actual.nombre)) {
      const otra = await this.repository.buscarPorNombreEnComuna(valores.nombre, valores.comunaId, id);
      if (otra) {
        throw new LocalidadDuplicadaError(`La localidad "${otra.nombre}" ya existe en esa comuna (código ${otra.id})`);
      }
    }

    await this.repository.update(id, valores);

    const guardada = await this.repository.getById(id);
    if (!guardada) throw new LocalidadNotFoundError(id);
    return guardada;
  }
}
