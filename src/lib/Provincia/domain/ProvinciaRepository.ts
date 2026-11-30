/**
 * Maestro de provincias (esquema `pos`, tabla pos.provincia; PK provincia_id).
 * Cuelga de una región (region_id) y la referencia pos.proveedor por provincia_id
 * (sin FK declarada). El código (provincia_id) lo digita el usuario en el alta.
 */
export interface ProvinciaListItem {
  id: number;
  nombre: string;
  regionId: number;
  /** Nombre de la región; vacío si region_id no existe en pos.region (hay provincias huérfanas en los datos). */
  region: string;
  /** País de la región (resuelto a través de ella); vacío si no se puede resolver. */
  pais: string;
  /** Código SAAD (saad_codigo). */
  saad: string;
  saadDescripcion: string;
  /** Proveedores de pos.proveedor que usan esta provincia. */
  proveedores: number;
}

export interface ProvinciaSearchResult {
  items: ProvinciaListItem[];
  total: number;
  page: number;
  pageSize: number;
}

/** Datos ya normalizados que se guardan en un alta (el código lo digita el usuario). */
export interface ProvinciaCreateValues {
  nombre: string;
  regionId: number;
  saad: string;
  saadDescripcion: string;
}

export interface ProvinciaRepository {
  search(q: string, page: number, pageSize: number): Promise<ProvinciaSearchResult>;
  getById(id: number): Promise<ProvinciaListItem | null>;
  /** Inserta la provincia con el código que digitó el usuario (provincia_id no es automático). externalid queda NULL. Devuelve el id. */
  create(id: number, values: ProvinciaCreateValues): Promise<number>;
  /** Cambia nombre, región, SAAD código y SAAD descripción. No toca provincia_id ni externalid. */
  update(id: number, values: ProvinciaCreateValues): Promise<void>;
  /**
   * Provincia de esa región con ese nombre (sin distinguir mayúsculas ni espacios de
   * borde), si existe. `excluirId` ignora esa provincia (la edición no choca consigo misma).
   */
  buscarPorNombreEnRegion(nombre: string, regionId: number, excluirId?: number): Promise<ProvinciaListItem | null>;
  regionExiste(regionId: number): Promise<boolean>;
}

/** Datos inválidos (obligatorios vacíos, largos excedidos, región inexistente). Responde 400. */
export class ProvinciaInvalidError extends Error {}

/** Ya existe una provincia con ese nombre en esa región. Responde 409. */
export class ProvinciaDuplicadaError extends ProvinciaInvalidError {}

export class ProvinciaNotFoundError extends Error {
  constructor(id: number) {
    super(`Provincia ${id} no encontrada`);
  }
}
