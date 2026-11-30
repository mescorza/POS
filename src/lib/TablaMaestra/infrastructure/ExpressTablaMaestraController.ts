import { NextFunction, Request, Response } from "express";

import { TablaMaestraCreate } from "../application/TablaMaestraCreate";
import { TablaMaestraDelete } from "../application/TablaMaestraDelete";
import { TablaMaestraEdit } from "../application/TablaMaestraEdit";
import { TablaMaestraSearch } from "../application/TablaMaestraSearch";
import {
  RegistroDuplicadoError,
  RegistroEnUsoError,
  RegistroInvalidoError,
  RegistroNoEncontradoError,
  TablaMaestraRepository,
} from "../domain/TablaMaestraRepository";

export class ExpressTablaMaestraController {
  constructor(private readonly repository: TablaMaestraRepository | null) {}

  /** GET /tablas/:tipo?q=&page=&size=&padre= (padre: sólo para sub-familias y sub-grupos) */
  search(req: Request, res: Response, next: NextFunction) {
    return this.responder(res, next, 200, (repository) => {
      const q = typeof req.query.q === "string" ? req.query.q : "";
      return new TablaMaestraSearch(repository).run(
        req.params.tipo,
        q,
        Number(req.query.page ?? 1),
        Number(req.query.size ?? 15),
        typeof req.query.padre === "string" ? req.query.padre : ""
      );
    });
  }

  /** POST /tablas/:tipo  { codigo, valores, padre? } -> 201 con el registro creado. */
  create(req: Request, res: Response, next: NextFunction) {
    return this.responder(res, next, 201, (repository) =>
      new TablaMaestraCreate(repository).run(req.params.tipo, req.body ?? {})
    );
  }

  /**
   * PUT /tablas/:tipo  { codigo, valores, padre? } -> 200 con el registro grabado.
   * El código va en el cuerpo: puede ser un signo (".") que en la ruta se perdería.
   */
  edit(req: Request, res: Response, next: NextFunction) {
    return this.responder(res, next, 200, (repository) =>
      new TablaMaestraEdit(repository).run(req.params.tipo, req.body ?? {})
    );
  }

  /** DELETE /tablas/:tipo?codigo=&padre= -> 200 con el registro eliminado; 409 si está en uso. */
  remove(req: Request, res: Response, next: NextFunction) {
    return this.responder(res, next, 200, (repository) =>
      new TablaMaestraDelete(repository).run(req.params.tipo, req.query)
    );
  }

  private async responder(
    res: Response,
    next: NextFunction,
    status: number,
    accion: (repository: TablaMaestraRepository) => Promise<unknown>
  ) {
    try {
      if (!this.repository) return res.status(503).json({ message: "DATABASE_URL no configurado" });
      return res.status(status).json(await accion(this.repository));
    } catch (error) {
      if (error instanceof RegistroDuplicadoError || error instanceof RegistroEnUsoError) {
        return res.status(409).json({ message: error.message });
      }
      if (error instanceof RegistroNoEncontradoError) return res.status(404).json({ message: error.message });
      if (error instanceof RegistroInvalidoError) return res.status(400).json({ message: error.message });
      next(error);
    }
  }
}
