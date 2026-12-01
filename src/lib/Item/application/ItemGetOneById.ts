import { ItemDetalle } from "../domain/Item";
import { ItemRepository } from "../domain/ItemRepository";

export class ItemGetOneById {
  constructor(private repository: ItemRepository) {}

  run(id: number): Promise<ItemDetalle | null> {
    return this.repository.getById(id);
  }
}
