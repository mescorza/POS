import { Cambios, CAMPOS, ItemDuplicadoError, ItemInvalidoError, NombreCampo } from "../domain/ItemModificacion";
import { ItemRepository } from "../domain/ItemRepository";

/*
 * Reglas comunes al alta y a la modificación. `cambios` es lo que se va a grabar
 * (en un alta, todo) y `despues`, cómo quedaría el ítem.
 */
export type ValoresItem = Record<NombreCampo, string | number | null>;

/** usuarioultmmodificacion es varchar(15). */
const LARGO_USUARIO = 15;

export function usuarioValido(usuario: unknown): string {
  const quien = typeof usuario === "string" ? usuario.trim().slice(0, LARGO_USUARIO) : "";
  if (!quien) throw new ItemInvalidoError("No se indicó el usuario que graba");
  return quien;
}

export const esCampo = (nombre: string): nombre is NombreCampo =>
  Object.prototype.hasOwnProperty.call(CAMPOS, nombre);

/** Los códigos elegidos deben existir; se graban como están en su tabla. */
export async function validarCodigos(repository: ItemRepository, cambios: Cambios, despues: ValoresItem) {
  if (cambios.proveedorId !== undefined && !(await repository.existeProveedor(Number(cambios.proveedorId)))) {
    throw new ItemInvalidoError("El Proveedor elegido no existe");
  }
  // Cambiar de familia obliga a revisar la sub-familia que quede.
  const revisar = new Set(Object.keys(cambios) as NombreCampo[]);
  if (revisar.has("familia")) revisar.add("subfamilia");

  for (const nombre of revisar) {
    const { etiqueta, regla } = CAMPOS[nombre];
    if (regla.clase !== "maestro") continue;
    const codigo = String(despues[nombre] ?? "");
    if (!codigo) continue;
    const padre = regla.maestro === "subfamilia" ? String(despues.familia ?? "") : undefined;
    if (padre === "") throw new ItemInvalidoError("Debe elegir la Familia antes que la Sub-Familia");
    const grabado = await repository.buscarCodigo(regla.maestro, codigo, padre);
    if (grabado === null) {
      const donde = padre ? ` en la Familia ${padre}` : "";
      throw new ItemInvalidoError(`${etiqueta} ${codigo} no existe${donde}`);
    }
    if (cambios[nombre] !== undefined) cambios[nombre] = grabado;
  }
}

export function validarStock(cambios: Cambios, despues: ValoresItem) {
  if (cambios.stockMinimo === undefined && cambios.stockMaximo === undefined) return;
  const { stockMinimo, stockMaximo } = despues;
  if (stockMinimo !== null && stockMaximo !== null && Number(stockMaximo) < Number(stockMinimo)) {
    throw new ItemInvalidoError("El Stock Máximo no puede ser menor que el Stock Mínimo");
  }
}

/** `excluirId` es el propio ítem; 0 en un alta. */
export async function validarDuplicados(
  repository: ItemRepository,
  excluirId: number,
  cambios: Cambios,
  despues: ValoresItem
) {
  if (cambios.codEmpresa !== undefined) {
    const otro = await repository.itemConCodEmpresa(String(cambios.codEmpresa), excluirId);
    if (otro) {
      throw new ItemDuplicadoError(`El Código Empresa ${cambios.codEmpresa} ya lo usa el ítem ${otro}`);
    }
  }
  const codigo = String(despues.codProveedor ?? "");
  if (codigo && (cambios.codProveedor !== undefined || cambios.proveedorId !== undefined)) {
    const otro = await repository.itemConCodProveedor(codigo, Number(despues.proveedorId), excluirId);
    if (otro) {
      throw new ItemDuplicadoError(`El Cod. Proveed. ${codigo} ya lo usa el ítem ${otro} del mismo proveedor`);
    }
  }
}
