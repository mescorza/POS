import { NextFunction, Request, Response } from "express";
import * as dotenv from "dotenv";
dotenv.config();

import { LocalidadCreate } from "../application/LocalidadCreate";
import { LocalidadEdit } from "../application/LocalidadEdit";
import { LocalidadSearch } from "../application/LocalidadSearch";
import { LocalidadDuplicadaError, LocalidadInvalidError, LocalidadNotFoundError } from "../domain/LocalidadRepository";
import { PostgresLocalidadRepository } from "./PostgresLocalidadRepository";

const databaseUrl = process.env.DATABASE_URL;
const repository = databaseUrl ? new PostgresLocalidadRepository(databaseUrl) : null;
const search = repository ? new LocalidadSearch(repository) : null;
const create = repository ? new LocalidadCreate(repository) : null;
const edit = repository ? new LocalidadEdit(repository) : null;

const str = (v: unknown) => (typeof v === "string" ? v : v === undefined || v === null ? "" : String(v));

export class ExpressLocalidadController {
  /** PUT /localidades/:id  { nombre, comunaId, saad, saadDescripcion } -> 200 con la localidad guardada. */
  async edit(req: Request, res: Response, next: NextFunction) {
    try {
      if (!edit) return res.status(503).json({ message: "DATABASE_URL no configurado" });
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ message: "id inválido" });
      const b = req.body ?? {};
      return res.json(
        await edit.run(id, {
          nombre: str(b.nombre),
          comunaId: Number(b.comunaId),
          saad: str(b.saad),
          saadDescripcion: str(b.saadDescripcion),
        })
      );
    } catch (error) {
      if (error instanceof LocalidadDuplicadaError) return res.status(409).json({ message: error.message });
      if (error instanceof LocalidadNotFoundError) return res.status(404).json({ message: error.message });
      if (error instanceof LocalidadInvalidError) return res.status(400).json({ message: error.message });
      next(error);
    }
  }

  /** POST /localidades  { id, nombre, comunaId, saad, saadDescripcion } -> 201 con la localidad creada. */
  async create(req: Request, res: Response, next: NextFunction) {
    try {
      if (!create) return res.status(503).json({ message: "DATABASE_URL no configurado" });
      const b = req.body ?? {};
      const creada = await create.run({
        id: Number(b.id),
        nombre: str(b.nombre),
        comunaId: Number(b.comunaId),
        saad: str(b.saad),
        saadDescripcion: str(b.saadDescripcion),
      });
      return res.status(201).json(creada);
    } catch (error) {
      if (error instanceof LocalidadDuplicadaError) return res.status(409).json({ message: error.message });
      if (error instanceof LocalidadInvalidError) return res.status(400).json({ message: error.message });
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
