import { Router } from "express";
import { ExpressLocalidadController } from "./ExpressLocalidadController";

const controller = new ExpressLocalidadController();

const ExpressLocalidadRouter = Router();

ExpressLocalidadRouter.get("/localidades", controller.search.bind(controller));
ExpressLocalidadRouter.post("/localidades", controller.create.bind(controller));
ExpressLocalidadRouter.put("/localidades/:id", controller.edit.bind(controller));

export { ExpressLocalidadRouter };
