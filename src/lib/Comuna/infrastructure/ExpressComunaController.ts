import { NextFunction, Request, Response } from "express";
import * as dotenv from "dotenv";
dotenv.config();

import { ComunaCreate } from "../application/ComunaCreate";
import { ComunaSearch } from "../application/ComunaSearch";
import { ComunaDuplicadaError, ComunaInvalidError } from "../domain/ComunaRepository";
import { PostgresComunaRepository } from "./PostgresComunaRepository";

const databaseUrl = process.env.DATABASE_URL;
const repository = databaseUrl ? new PostgresComunaRepository(databaseUrl) : null;
const search = repository ? new ComunaSearch(repository) : null;
const create = repository ? new ComunaCreate(repository) : null;

const str = (v: unknown) => (typeof v === "string" ? v : v === undefined || v === null ? "" : String(v));

export class ExpressComunaController {
  /** POST /comunas  { id, nombre, ciudadId, saad, saadDescripcion } -> 201 con la comuna creada. */
  async create(req: Request, res: Response, next: NextFunction) {
    try {
      if (!create) return res.status(503).json({ message: "DATABASE_URL no configurado" });
      const b = req.body ?? {};
      const creada = await create.run({
        id: Number(b.id),
        nombre: str(b.nombre),
        ciudadId: Number(b.ciudadId),
        saad: str(b.saad),
        saadDescripcion: str(b.saadDescripcion),
      });
      return res.status(201).json(creada);
    } catch (error) {
      if (error instanceof ComunaDuplicadaError) return res.status(409).json({ message: error.message });
      if (error instanceof ComunaInvalidError) return res.status(400).json({ message: error.message });
      next(error);
    }
  }

  async search(req: Request, res: Response, next: NextFunction) {
    try {
      if (!search) return res.status(503).json({ message: "DATABASE_URL no configurado" });
      const q = typeof req.query.q === "string" ? req.query.q : "";
      return res.json(await search.run(q, Number(req.query.page ?? 1), Number(req.query.size ?? 15)));
    } catch (error) {
      next(error);
    }
  }
}
