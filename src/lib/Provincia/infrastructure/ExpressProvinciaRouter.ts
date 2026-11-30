import { Router } from "express";
import { ExpressProvinciaController } from "./ExpressProvinciaController";

const controller = new ExpressProvinciaController();

const ExpressProvinciaRouter = Router();

ExpressProvinciaRouter.get("/provincias", controller.search.bind(controller));
ExpressProvinciaRouter.post("/provincias", controller.create.bind(controller));
ExpressProvinciaRouter.put("/provincias/:id", controller.edit.bind(controller));

export { ExpressProvinciaRouter };
