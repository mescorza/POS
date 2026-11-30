import { httpJson } from "../../../shared/infrastructure/httpRequest";

/** Adaptador hacia ExpressCiudadRouter. Los tipos espejan src/lib/Ciudad/domain. */
export interface CiudadListItem {
  id: number;
  nombre: string;
  regionId: number;
  region: string;
  pais: string;
  saad: string;
  saadDescripcion: string;
  comunas: number;
  proveedores: number;
}

export interface CiudadSearchResult {
  items: CiudadListItem[];
  total: number;
  page: number;
  pageSize: number;
}

export interface CiudadCreateInput {
  /** Código que digita el usuario. */
  id: number;
  nombre: string;
  regionId: number;
  saad: string;
  /** Vacío = el servidor usa el nombre. */
  saadDescripcion: string;
}

export class CiudadHttpGateway {
  /** Cambia los datos de la ciudad (el código no cambia); devuelve el registro guardado. */
  update(id: number, input: Omit<CiudadCreateInput, "id">): Promise<CiudadListItem> {
    return httpJson("PUT", `/ciudades/${id}`, input);
  }

  /** Devuelve el registro creado. */
  create(input: CiudadCreateInput): Promise<CiudadListItem> {
    return httpJson("POST", "/ciudades", input);
  }

  search(q: string, page: number, size: number): Promise<CiudadSearchResult> {
    const params = new URLSearchParams({ q, page: String(page), size: String(size) });
    return httpJson("GET", `/ciudades?${params.toString()}`);
  }
}
