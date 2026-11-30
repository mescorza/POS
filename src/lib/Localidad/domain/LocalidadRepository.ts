/**
 * Maestro de localidades (esquema `pos`, tabla pos.localidad; PK localidad_id).
 * Cuelga de una comuna (comuna_id) y la referencia pos.proveedor por localidad_id
 * (sin FK declarada). El código (localidad_id) lo digita el usuario en el alta.
 */
export interface LocalidadListItem {
  id: number;
  nombre: string;
  comunaId: number;
  /** Nombre de la comuna; vacío si comuna_id no existe en pos.comuna (hay localidades huérfanas en los datos). */
  comuna: string;
  /** Ciudad de la comuna (resuelto a través de ella); vacío si no se puede resolver. */
  ciudad: string;
  /** Código SAAD (saad_codigo). */
  saad: string;
  saadDescripcion: string;
  /** Proveedores de pos.proveedor que usan esta localidad (allí localidad_id es texto). */
  proveedores: number;
}

export interface LocalidadSearchResult {
  items: LocalidadListItem[];
  total: number;
  page: number;
  pageSize: number;
}

/** Datos ya normalizados que se guardan en un alta (el código lo digita el usuario). */
export interface LocalidadCreateValues {
  nombre: string;
  comunaId: number;
  saad: string;
  saadDescripcion: string;
}

export interface LocalidadRepository {
  search(q: string, page: number, pageSize: number): Promise<LocalidadSearchResult>;
  getById(id: number): Promise<LocalidadListItem | null>;
  /** Inserta la localidad con el código que digitó el usuario (localidad_id no es automático). externalid queda NULL. Devuelve el id. */
  create(id: number, values: LocalidadCreateValues): Promise<number>;
  /** Cambia nombre, comuna, SAAD código y SAAD descripción. No toca localidad_id ni externalid. */
  update(id: number, values: LocalidadCreateValues): Promise<void>;
  /**
   * Localidad de esa comuna con ese nombre (sin distinguir mayúsculas ni espacios de
   * borde), si existe. `excluirId` ignora esa localidad (la edición no choca consigo misma).
   */
  buscarPorNombreEnComuna(nombre: string, comunaId: number, excluirId?: number): Promise<LocalidadListItem | null>;
  comunaExiste(comunaId: number): Promise<boolean>;
}

/** Datos inválidos (obligatorios vacíos, largos excedidos, comuna inexistente). Responde 400. */
export class LocalidadInvalidError extends Error {}

/** Ya existe una localidad con ese nombre en esa comuna. Responde 409. */
export class LocalidadDuplicadaError extends LocalidadInvalidError {}

export class LocalidadNotFoundError extends Error {
  constructor(id: number) {
    super(`Localidad ${id} no encontrada`);
  }
}
