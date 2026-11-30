import { CampoDefinicion, Jerarquia } from "../domain/TablaDefinicion";
import { Registro, TablaMaestraRepository } from "../domain/TablaMaestraRepository";
import { exigirDefinicion } from "./TablaMaestraEntrada";

export interface TablaMaestraSearchResult {
  /** Lo que la pantalla necesita para dibujarse (sin nombres de tabla). */
  definicion: {
    titulo: string;
    etiquetaCodigo: string;
    largoCodigo: number;
    campos: CampoDefinicion[];
    jerarquia?: Omit<Jerarquia, "columnaPadre">;
  };
  items: Registro[];
  total: number;
  page: number;
  pageSize: number;
}

export class TablaMaestraSearch {
  constructor(private readonly repository: TablaMaestraRepository) {}

  async run(tipo: string, q: string, page: number, pageSize: number, padre = ""): Promise<TablaMaestraSearchResult> {
    const def = exigirDefinicion(tipo);
    const safePage = Number.isInteger(page) && page > 0 ? page : 1;
    const safeSize = Number.isInteger(pageSize) && pageSize > 0 ? Math.min(pageSize, 100) : 15;
    const { items, total } = await this.repository.search(def, q.trim(), safePage, safeSize, padre.trim());
    const { titulo, etiquetaCodigo, largoCodigo, campos } = def;
    const definicion: TablaMaestraSearchResult["definicion"] = { titulo, etiquetaCodigo, largoCodigo, campos };
    if (def.jerarquia) {
      const { columnaPadre, ...jerarquia } = def.jerarquia;
      definicion.jerarquia = jerarquia;
    }
    return { definicion, items, total, page: safePage, pageSize: safeSize };
  }
}
