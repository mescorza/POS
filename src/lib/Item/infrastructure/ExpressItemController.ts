import { NextFunction, Request, Response } from "express";
import { ItemCreate } from "../application/ItemCreate";
import { ItemDescExtendida } from "../application/ItemDescExtendida";
import { ItemEdit } from "../application/ItemEdit";
import { ItemGetOneById } from "../application/ItemGetOneById";
import { ItemSearch } from "../application/ItemSearch";
import { ItemDuplicadoError, ItemInvalidoError, ItemNoEncontradoError } from "../domain/ItemModificacion";
import { ItemRepository } from "../domain/ItemRepository";

const SIN_BASE = { message: "DATABASE_URL no configurado" };
/** item_id es integer: un valor mayor haría fallar la consulta. */
const ID_MAXIMO = 2147483647;

const idValido = (id: number) => Number.isInteger(id) && id > 0 && id <= ID_MAXIMO;

export class ExpressItemController {
  constructor(private repository: ItemRepository | null) {}

  async search(req: Request, res: Response, next: NextFunction) {
    try {
      if (!this.repository) return res.status(503).json(SIN_BASE);
      const q = typeof req.query.q === "string" ? req.query.q : "";
      const page = Number(req.query.page ?? 1);
      const size = Number(req.query.size ?? 15);
      return res.json(await new ItemSearch(this.repository).run(q, page, size));
    } catch (error) {
      next(error);
    }
  }

  async getOneById(req: Request, res: Response, next: NextFunction) {
    try {
      if (!this.repository) return res.status(503).json(SIN_BASE);
      const id = Number(req.params.id);
      if (!idValido(id)) return res.status(400).json({ message: "id inválido" });
      const item = await new ItemGetOneById(this.repository).run(id);
      if (!item) return res.status(404).json({ message: "Ítem no encontrado" });
      return res.json(item);
    } catch (error) {
      next(error);
    }
  }

  /** POST /items  { valores: { codItem1, codItem2, campo: valor }, usuario } */
  async create(req: Request, res: Response, next: NextFunction) {
    try {
      if (!this.repository) return res.status(503).json(SIN_BASE);
      const { valores, usuario } = req.body ?? {};
      return res.status(201).json(await new ItemCreate(this.repository).run(valores, usuario));
    } catch (error) {
      if (error instanceof ItemInvalidoError) return res.status(400).json({ message: error.message });
      if (error instanceof ItemDuplicadoError) return res.status(409).json({ message: error.message });
      next(error);
    }
  }

  /** GET /items/:id/descripcion-extendida */
  async getDescExtendida(req: Request, res: Response, next: NextFunction) {
    try {
      if (!this.repository) return res.status(503).json(SIN_BASE);
      const id = Number(req.params.id);
      if (!idValido(id)) return res.status(400).json({ message: "id inválido" });
      return res.json(await new ItemDescExtendida(this.repository).get(id));
    } catch (error) {
      if (error instanceof ItemNoEncontradoError) return res.status(404).json({ message: error.message });
      next(error);
    }
  }

  /** PUT /items/:id/descripcion-extendida  { lineas: string[], usuario } */
  async putDescExtendida(req: Request, res: Response, next: NextFunction) {
    try {
      if (!this.repository) return res.status(503).json(SIN_BASE);
      const id = Number(req.params.id);
      if (!idValido(id)) return res.status(400).json({ message: "id inválido" });
      const { lineas, usuario } = req.body ?? {};
      return res.json(await new ItemDescExtendida(this.repository).save(id, lineas, usuario));
    } catch (error) {
      if (error instanceof ItemInvalidoError) return res.status(400).json({ message: error.message });
      if (error instanceof ItemNoEncontradoError) return res.status(404).json({ message: error.message });
      next(error);
    }
  }

  /** PATCH /items/:id  { cambios: { campo: valor }, usuario } */
  async edit(req: Request, res: Response, next: NextFunction) {
    try {
      if (!this.repository) return res.status(503).json(SIN_BASE);
      const id = Number(req.params.id);
      if (!idValido(id)) return res.status(400).json({ message: "id inválido" });
      const { cambios, usuario } = req.body ?? {};
      return res.json(await new ItemEdit(this.repository).run(id, cambios, usuario));
    } catch (error) {
      if (error instanceof ItemInvalidoError) return res.status(400).json({ message: error.message });
      if (error instanceof ItemNoEncontradoError) return res.status(404).json({ message: error.message });
      if (error instanceof ItemDuplicadoError) return res.status(409).json({ message: error.message });
      next(error);
    }
  }
}
