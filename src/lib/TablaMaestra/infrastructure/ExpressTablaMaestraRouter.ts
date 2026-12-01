import { Router } from "express";
import * as dotenv from "dotenv";
import { Pool } from "pg";
import { TablaMaestraRepository } from "../domain/TablaMaestraRepository";
import { ExpressTablaMaestraController } from "./ExpressTablaMaestraController";
import { PostgresTablaMaestraRepository } from "./PostgresTablaMaestraRepository";

dotenv.config();

export function crearTablaMaestraRouter(repository: TablaMaestraRepository | null): Router {
  const controller = new ExpressTablaMaestraController(repository);
  const router = Router();
  router.get("/tablas/:tipo", controller.search.bind(controller));
  router.post("/tablas/:tipo", controller.create.bind(controller));
  router.put("/tablas/:tipo", controller.edit.bind(controller));
  router.delete("/tablas/:tipo", controller.remove.bind(controller));
  return router;
}

const databaseUrl = process.env.DATABASE_URL;

export const ExpressTablaMaestraRouter = crearTablaMaestraRouter(
  databaseUrl ? new PostgresTablaMaestraRepository(new Pool({ connectionString: databaseUrl })) : null
);
