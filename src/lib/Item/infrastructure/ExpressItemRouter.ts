import { json, Router } from "express";
import * as dotenv from "dotenv";
import { Pool } from "pg";
import { ItemRepository } from "../domain/ItemRepository";
import { ExpressItemController } from "./ExpressItemController";
import { PostgresItemRepository } from "./PostgresItemRepository";

dotenv.config();

export function crearItemRouter(repository: ItemRepository | null): Router {
  const controller = new ExpressItemController(repository);
  const router = Router();
  router.get("/items", controller.search.bind(controller));
  router.get("/items/:id", controller.getOneById.bind(controller));
  router.get("/items/:id/descripcion-extendida", controller.getDescExtendida.bind(controller));
  router.put("/items/:id/descripcion-extendida", json(), controller.putDescExtendida.bind(controller));
  router.post("/items", json(), controller.create.bind(controller));
  router.patch("/items/:id", json(), controller.edit.bind(controller));
  return router;
}

const databaseUrl = process.env.DATABASE_URL;

export const ExpressItemRouter = crearItemRouter(
  databaseUrl ? new PostgresItemRepository(new Pool({ connectionString: databaseUrl })) : null
);
