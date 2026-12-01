import { DescExtendida, maxLineas, normalizarLineas } from "../domain/ItemDescExtendida";
import { ItemNoEncontradoError } from "../domain/ItemModificacion";
import { ItemRepository } from "../domain/ItemRepository";
import { usuarioValido } from "./ItemReglas";

/** Consulta y reemplaza las líneas de la descripción extendida de un ítem. */
export class ItemDescExtendida {
  constructor(private repository: ItemRepository) {}

  async get(id: number): Promise<DescExtendida> {
    const lineas = await this.repository.lineasDescExtendida(id);
    if (!lineas) throw new ItemNoEncontradoError();
    return { lineas, maxLineas: maxLineas() };
  }

  /** Deja exactamente esas líneas; una lista vacía borra la descripción. */
  async save(id: number, entrada: unknown, usuario: unknown): Promise<DescExtendida> {
    const quien = usuarioValido(usuario);
    const lineas = normalizarLineas(entrada);
    if (!(await this.repository.guardarDescExtendida(id, lineas, quien))) throw new ItemNoEncontradoError();
    return { lineas, maxLineas: maxLineas() };
  }
}
