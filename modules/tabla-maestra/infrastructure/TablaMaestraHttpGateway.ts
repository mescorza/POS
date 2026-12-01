import { httpJson } from "../../../shared/infrastructure/httpRequest";

/** Adaptador hacia ExpressTablaMaestraRouter. Los tipos espejan src/lib/TablaMaestra. */
export interface CampoDefinicion {
  nombre: string;
  etiqueta: string;
  largo: number;
  obligatorio: boolean;
  entero?: boolean;
}

export interface Registro {
  codigo: string;
  valores: Record<string, string>;
  /** Código del padre, en sub-familias y sub-grupos. */
  padre?: string;
}

export interface Jerarquia {
  esHijo: boolean;
  tipoPadre: string;
  nombrePadre: string;
  nombreHijo: string;
}

export interface TablaMaestraSearchResult {
  definicion: {
    titulo: string;
    etiquetaCodigo: string;
    largoCodigo: number;
    campos: CampoDefinicion[];
    jerarquia?: Jerarquia;
  };
  items: Registro[];
  total: number;
  page: number;
  pageSize: number;
}

export class TablaMaestraHttpGateway {
  constructor(private readonly tipo: string) {}

  private get ruta(): string {
    return `/tablas/${this.tipo}`;
  }

  search(q: string, page: number, size: number, padre = ""): Promise<TablaMaestraSearchResult> {
    const params = new URLSearchParams({ q, page: String(page), size: String(size) });
    if (padre) params.set("padre", padre);
    return httpJson("GET", `${this.ruta}?${params.toString()}`);
  }

  /** Devuelve el registro creado. */
  create(registro: Registro): Promise<Registro> {
    return httpJson("POST", this.ruta, registro);
  }

  /** Cambia los campos (el código no cambia); devuelve el registro grabado. */
  update(registro: Registro): Promise<Registro> {
    return httpJson("PUT", this.ruta, registro);
  }

  /** Elimina el registro; devuelve lo eliminado. Falla si está en uso. */
  remove({ codigo, padre }: Registro): Promise<Registro> {
    const params = new URLSearchParams({ codigo });
    if (padre) params.set("padre", padre);
    return httpJson("DELETE", `${this.ruta}?${params.toString()}`);
  }
}
