import { ItemSearchResult } from "../domain/Item";
import { ItemRepository } from "../domain/ItemRepository";

const PAGINA_MAXIMA = 100;

export class ItemSearch {
  constructor(private repository: ItemRepository) {}

  run(q: string, page: number, pageSize: number): Promise<ItemSearchResult> {
    const pagina = Number.isInteger(page) && page > 0 ? page : 1;
    const tamano = Number.isInteger(pageSize) && pageSize > 0 ? Math.min(pageSize, PAGINA_MAXIMA) : 15;
    return this.repository.search(q.trim(), pagina, tamano);
  }
}
