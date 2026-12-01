import { ProvinciaRepository, ProvinciaSearchResult } from "../domain/ProvinciaRepository";

export class ProvinciaSearch {
  constructor(private readonly repository: ProvinciaRepository) {}

  async run(q: string, page: number, pageSize: number): Promise<ProvinciaSearchResult> {
    const safePage = Number.isInteger(page) && page > 0 ? page : 1;
    const safeSize = Number.isInteger(pageSize) && pageSize > 0 ? Math.min(pageSize, 100) : 15;
    return this.repository.search(q.trim(), safePage, safeSize);
  }
}
