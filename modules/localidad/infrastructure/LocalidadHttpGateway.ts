import { httpJson } from "../../../shared/infrastructure/httpRequest";

/** Adaptador hacia ExpressLocalidadRouter. Los tipos espejan src/lib/Localidad/domain. */
export interface LocalidadListItem {
  id: number;
  nombre: string;
  comunaId: number;
  comuna: string;
  ciudad: string;
  saad: string;
  saadDescripcion: string;
  proveedores: number;
}

export interface LocalidadSearchResult {
  items: LocalidadListItem[];
  total: number;
  page: number;
  pageSize: number;
}

export interface LocalidadCreateInput {
  /** Código que digita el usuario. */
  id: number;
  nombre: string;
  comunaId: number;
  saad: string;
  /** Vacío = el servidor usa el nombre. */
  saadDescripcion: string;
}

export class LocalidadHttpGateway {
  /** Cambia los datos de la localidad (el código no cambia); devuelve el registro guardado. */
  update(id: number, input: Omit<LocalidadCreateInput, "id">): Promise<LocalidadListItem> {
    return httpJson("PUT", `/localidades/${id}`, input);
  }

  /** Devuelve el registro creado. */
  create(input: LocalidadCreateInput): Promise<LocalidadListItem> {
    return httpJson("POST", "/localidades", input);
  }

  search(q: string, page: number, size: number): Promise<LocalidadSearchResult> {
    const params = new URLSearchParams({ q, page: String(page), size: String(size) });
    return httpJson("GET", `/localidades?${params.toString()}`);
  }
}
