import { httpJson } from "../../../shared/infrastructure/httpRequest";

/** Adaptador hacia ExpressProvinciaRouter. Los tipos espejan src/lib/Provincia/domain. */
export interface ProvinciaListItem {
  id: number;
  nombre: string;
  regionId: number;
  region: string;
  pais: string;
  saad: string;
  saadDescripcion: string;
  proveedores: number;
}

export interface ProvinciaSearchResult {
  items: ProvinciaListItem[];
  total: number;
  page: number;
  pageSize: number;
}

export interface ProvinciaCreateInput {
  /** Código que digita el usuario. */
  id: number;
  nombre: string;
  regionId: number;
  saad: string;
  /** Vacío = el servidor usa el nombre. */
  saadDescripcion: string;
}

export class ProvinciaHttpGateway {
  /** Cambia los datos de la provincia (el código no cambia); devuelve el registro guardado. */
  update(id: number, input: Omit<ProvinciaCreateInput, "id">): Promise<ProvinciaListItem> {
    return httpJson("PUT", `/provincias/${id}`, input);
  }

  /** Devuelve el registro creado. */
  create(input: ProvinciaCreateInput): Promise<ProvinciaListItem> {
    return httpJson("POST", "/provincias", input);
  }

  search(q: string, page: number, size: number): Promise<ProvinciaSearchResult> {
    const params = new URLSearchParams({ q, page: String(page), size: String(size) });
    return httpJson("GET", `/provincias?${params.toString()}`);
  }
}
