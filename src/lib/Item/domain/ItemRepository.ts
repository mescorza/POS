import { ItemDetalle, ItemSearchResult } from "./Item";
import { CodigoItem } from "./ItemAlta";
import { Cambios, Maestro } from "./ItemModificacion";

export interface ItemRepository {
  /** Busca por Código Ítem (016-334 o 016-), Código Empresa o Descripción. */
  search(q: string, page: number, pageSize: number): Promise<ItemSearchResult>;
  getById(id: number): Promise<ItemDetalle | null>;
  /** Inserta el ítem y devuelve su item_id; ItemDuplicadoError si el código ya existe. */
  create(codigo: CodigoItem, valores: Cambios, usuario: string): Promise<number>;
  existeCodigoItem(codigo: CodigoItem): Promise<boolean>;
  /** Graba sólo esas columnas y la marca de modificación; false si no existe. */
  update(id: number, cambios: Cambios, usuario: string): Promise<boolean>;
  /** Líneas de la descripción extendida, en orden; null si el ítem no existe. */
  lineasDescExtendida(id: number): Promise<string[] | null>;
  /** Reemplaza las líneas y marca la modificación; false si el ítem no existe. */
  guardarDescExtendida(id: number, lineas: string[], usuario: string): Promise<boolean>;
  existeProveedor(proveedorId: number): Promise<boolean>;
  /** El código tal como está en su tabla; `padre` es la familia de una sub-familia. */
  buscarCodigo(maestro: Maestro, codigo: string, padre?: string): Promise<string | null>;
  /** Código Ítem de otro ítem con ese Código Empresa. */
  itemConCodEmpresa(codEmpresa: string, excluirId: number): Promise<string | null>;
  /** Código Ítem de otro ítem del proveedor con ese código. */
  itemConCodProveedor(codigo: string, proveedorId: number, excluirId: number): Promise<string | null>;
}
