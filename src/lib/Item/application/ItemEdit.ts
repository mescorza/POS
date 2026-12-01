import { ItemDetalle } from "../domain/Item";
import { Cambios, ItemInvalidoError, ItemNoEncontradoError, normalizar } from "../domain/ItemModificacion";
import { ItemRepository } from "../domain/ItemRepository";
import { esCampo, usuarioValido, validarCodigos, validarDuplicados, validarStock, ValoresItem } from "./ItemReglas";

/** El valor que hoy tiene cada campo, en la misma forma en que se graba. */
function actual(item: ItemDetalle): ValoresItem {
  return {
    descripcion: item.descripcion,
    estado: item.estado.codigo,
    itemWeb: item.itemWeb.codigo,
    codEmpresa: item.codEmpresa,
    codUniversal: item.codUniversal || null,
    proveedorId: item.proveedorId,
    codProveedor: item.codProveedor,
    origen: item.origen.codigo,
    aplicacion: item.aplicacion.codigo,
    peso: item.peso,
    alto: item.alto,
    largo: item.largo,
    ancho: item.ancho,
    tipoItem: item.tipoItem.codigo,
    rotLogistica: item.rotLogistica.codigo,
    familia: item.familia.codigo,
    subfamilia: item.subfamilia.codigo,
    procedencia: item.procedencia.codigo,
    stockMinimo: item.stockMinimo,
    stockMaximo: item.stockMaximo,
    seriado: item.seriado.codigo,
    diasReposicion: item.diasReposicion,
    lealtadComercial: item.lealtadComercial.codigo,
    gravadoIva: item.gravadoIva.codigo,
  };
}

/**
 * Modifica un ítem. Sólo se graba, y sólo se valida, lo que cambia: los datos
 * migrados que ya incumplen una regla no impiden modificar otros campos.
 */
export class ItemEdit {
  constructor(private repository: ItemRepository) {}

  async run(id: number, entrada: unknown, usuario: unknown): Promise<ItemDetalle> {
    if (!entrada || typeof entrada !== "object" || Array.isArray(entrada)) {
      throw new ItemInvalidoError("No se indicaron los cambios");
    }
    const quien = usuarioValido(usuario);

    const item = await this.repository.getById(id);
    if (!item) throw new ItemNoEncontradoError();
    const antes = actual(item);

    const cambios: Cambios = {};
    for (const [nombre, valor] of Object.entries(entrada)) {
      if (!esCampo(nombre)) throw new ItemInvalidoError(`El campo "${nombre}" no se puede modificar`);
      // Un valor que vuelve tal como está no es un cambio, aunque hoy no sea válido.
      if (valor === antes[nombre]) continue;
      const nuevo = normalizar(nombre, valor);
      if (nuevo !== antes[nombre]) cambios[nombre] = nuevo;
    }
    if (!Object.keys(cambios).length) return item;

    const despues = { ...antes, ...cambios };
    await validarCodigos(this.repository, cambios, despues);
    validarStock(cambios, despues);
    await validarDuplicados(this.repository, id, cambios, despues);

    if (!(await this.repository.update(id, cambios, quien))) throw new ItemNoEncontradoError();
    return (await this.repository.getById(id)) as ItemDetalle;
  }
}
