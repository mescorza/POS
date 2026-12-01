import { httpJson } from "../../../shared/infrastructure/httpRequest";

/**
 * Adaptador del módulo Ítem hacia la API Express (ExpressItemRouter): consulta,
 * modificación y alta. Los tipos espejan src/lib/Item/domain.
 */
export interface CodigoDesc {
  codigo: string;
  descripcion: string;
}

export interface ItemListado {
  id: number;
  codigoItem: string;
  codEmpresa: string;
  descripcion: string;
  proveedor: string;
  estado: CodigoDesc;
}

export interface ItemSearchResult {
  items: ItemListado[];
  total: number;
  page: number;
  pageSize: number;
}

export interface ItemDetalle {
  id: number;
  codItem1: string;
  codItem2: string;
  fechaIncorporacion: string;
  descripcion: string;
  estado: CodigoDesc;
  itemWeb: CodigoDesc;
  codEmpresa: string;
  codUniversal: string;
  proveedor: CodigoDesc;
  proveedorId: number;
  codProveedor: string;
  origen: CodigoDesc;
  aplicacion: CodigoDesc;
  peso: number | null;
  alto: number | null;
  largo: number | null;
  ancho: number | null;
  tipoItem: CodigoDesc;
  rotLogistica: CodigoDesc;
  familia: CodigoDesc;
  subfamilia: CodigoDesc;
  procedencia: CodigoDesc;
  stockMinimo: number | null;
  stockMaximo: number | null;
  fechaCosto: string;
  costoPromedio: number | null;
  controlaSaldos: CodigoDesc;
  seriado: CodigoDesc;
  diasReposicion: number | null;
  lealtadComercial: CodigoDesc;
  gravadoIva: CodigoDesc;
}

/** Campo modificado → texto escrito; el backend lo valida y convierte. */
export type ItemCambios = Partial<Record<string, string>>;

export class ItemHttpGateway {
  search(q: string, page: number, size: number): Promise<ItemSearchResult> {
    const params = new URLSearchParams({ q, page: String(page), size: String(size) });
    return httpJson<ItemSearchResult>("GET", `/items?${params}`);
  }

  getById(id: number): Promise<ItemDetalle> {
    return httpJson<ItemDetalle>("GET", `/items/${id}`);
  }

  /** Alta con el Código Ítem y los datos digitados; devuelve el ítem creado. */
  create(valores: ItemCambios, usuario: string): Promise<ItemDetalle> {
    return httpJson<ItemDetalle>("POST", "/items", { valores, usuario });
  }

  /** Graba sólo los campos enviados; devuelve el ítem como quedó. */
  update(id: number, cambios: ItemCambios, usuario: string): Promise<ItemDetalle> {
    return httpJson<ItemDetalle>("PATCH", `/items/${id}`, { cambios, usuario });
  }
}
