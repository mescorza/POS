/**
 * Maestro de comunas (esquema `pos`, tabla pos.comuna; PK comuna_id).
 * Cuelga de una ciudad (ciudad_id) y la referencia pos.localidad por comuna_id.
 * pos.proveedor la referencia por comuna_id. Etapa 1: sólo consulta.
 */
export interface ComunaListItem {
  id: number;
  nombre: string;
  ciudadId: number;
  /** Nombre de la ciudad; vacío si ciudad_id no existe en pos.ciudad (hay una comuna huérfana). */
  ciudad: string;
  /** Región de la ciudad; vacío si no se puede resolver. */
  region: string;
  /** Código SAAD (saad_codigo). */
  saad: string;
  saadDescripcion: string;
  /** Localidades de pos.localidad que cuelgan de esta comuna. */
  localidades: number;
  /** Proveedores de pos.proveedor que usan esta comuna (comuna_id). */
  proveedores: number;
}

export interface ComunaSearchResult {
  items: ComunaListItem[];
  total: number;
  page: number;
  pageSize: number;
}

/** Datos ya normalizados que se guardan en un alta (el código lo digita el usuario). */
export interface ComunaCreateValues {
  nombre: string;
  ciudadId: number;
  saad: string;
  saadDescripcion: string;
}

export interface ComunaRepository {
  search(q: string, page: number, pageSize: number): Promise<ComunaSearchResult>;
  getById(id: number): Promise<ComunaListItem | null>;
  /** Inserta la comuna con el código que digitó el usuario (comuna_id no es automático). externalid queda NULL. Devuelve el id. */
  create(id: number, values: ComunaCreateValues): Promise<number>;
  /** Comuna de esa ciudad con ese nombre (sin distinguir mayúsculas ni espacios de borde), si existe. */
  buscarPorNombreEnCiudad(nombre: string, ciudadId: number): Promise<ComunaListItem | null>;
  ciudadExiste(ciudadId: number): Promise<boolean>;
}

/** Datos inválidos (obligatorios vacíos, largos excedidos, ciudad inexistente). Responde 400. */
export class ComunaInvalidError extends Error {}

/** Ya existe una comuna con ese nombre en esa ciudad, o ese código. Responde 409. */
export class ComunaDuplicadaError extends ComunaInvalidError {}

export class ComunaNotFoundError extends Error {
  constructor(id: number) {
    super(`Comuna ${id} no encontrada`);
  }
}
