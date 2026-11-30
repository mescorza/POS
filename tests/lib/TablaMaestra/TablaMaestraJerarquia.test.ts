import * as dotenv from "dotenv";
import express = require("express");
import { Pool, PoolClient } from "pg";
import request = require("supertest");
import { crearTablaMaestraRouter } from "../../../src/lib/TablaMaestra/infrastructure/ExpressTablaMaestraRouter";
import { PostgresTablaMaestraRepository } from "../../../src/lib/TablaMaestra/infrastructure/PostgresTablaMaestraRepository";

dotenv.config();

/**
 * Familias / Sub-Familias y Grupos / Sub-Grupos contra la base real, dentro de una
 * transacción que se deshace (ROLLBACK). Usa códigos "~.." para no chocar con datos.
 */
const pool = new Pool({ connectionString: process.env.DATABASE_URL });
let client: PoolClient;
let app: express.Express;

afterAll(() => pool.end());

describe.each([
  ["familia", "subfamilia", "pos.familia", "familia_id", "familia_padre_id", "Familia", "Sub-Familia"],
  ["grupo", "subgrupo", "pos.grupo", "grupo_id", "grupo_padre_id", "Grupo", "SubGrupo"],
])("%s / %s", (raiz, hijo, tabla, columna, columnaPadre, nombrePadre, nombreHijo) => {
  const crear = (tipo: string, codigo: string, descripcion: string, padre?: string) =>
    request(app).post(`/tablas/${tipo}`).send({ codigo, valores: { descripcion }, padre });
  const listar = async (tipo: string, padre = "", q = "~") =>
    (await request(app).get(`/tablas/${tipo}`).query({ q, padre, size: 100 })).body;
  const codigos = (r: { items: { codigo: string }[] }) => r.items.map((x) => x.codigo);
  const fila = async (codigo: string) =>
    (await client.query(`SELECT * FROM ${tabla} WHERE ${columna} = $1`, [codigo])).rows[0];

  // Dos padres (~A, ~B) y un hijo de cada uno (~1, ~2).
  beforeEach(async () => {
    client = await pool.connect();
    await client.query("BEGIN");
    app = express();
    app.use(express.json());
    app.use(crearTablaMaestraRouter(new PostgresTablaMaestraRepository(client)));
    for (const r of [
      await crear(raiz, "~A", "MOTOR"),
      await crear(raiz, "~B", "FRENOS"),
      await crear(hijo, "~1", "PISTONES", "~A"),
      await crear(hijo, "~2", "PASTILLAS", "~B"),
    ]) {
      expect(r.body).toHaveProperty("codigo");
    }
  });

  afterEach(async () => {
    await client.query("ROLLBACK");
    client.release();
  });

  it("graba el padre vacío en el primer nivel y el código del padre en el hijo", async () => {
    expect(await fila("~A")).toEqual({ [columna]: "~A", descripcion: "MOTOR", [columnaPadre]: null });
    expect(await fila("~1")).toEqual({ [columna]: "~1", descripcion: "PISTONES", [columnaPadre]: "~A" });
  });

  it("ignora el padre enviado al crear un registro de primer nivel", async () => {
    expect((await crear(raiz, "~C", "OTRO", "~A")).status).toBe(201);
    expect((await fila("~C"))[columnaPadre]).toBeNull();
  });

  it("el primer nivel no lista hijos", async () => {
    expect(codigos(await listar(raiz))).toEqual(["~A", "~B"]);
    expect(codigos(await listar(raiz, "", "PISTONES"))).toEqual([]);
  });

  it("el segundo nivel lista sólo los hijos del padre elegido, también al buscar", async () => {
    expect(codigos(await listar(hijo, "~A"))).toEqual(["~1"]);
    expect(codigos(await listar(hijo, "~B"))).toEqual(["~2"]);
    expect(codigos(await listar(hijo, "~A", "PASTILLAS"))).toEqual([]);
  });

  it("sin padre elegido entrega la definición y ningún registro", async () => {
    const r = await listar(hijo);
    expect(r.items).toEqual([]);
    expect(r.total).toBe(0);
    expect(r.definicion.jerarquia).toEqual({ esHijo: true, tipoPadre: raiz, nombrePadre, nombreHijo });
  });

  it.each([
    ["", "debe elegir uno"],
    ["~Z", "no existe"],
    ["~1", "es un hijo: no hay tercer nivel"],
  ])("rechaza un hijo con padre %j (%s)", async (padre) => {
    const r = await crear(hijo, "~9", "X", padre);
    expect(r.status).toBe(400);
    expect(r.body.message).toBe(padre ? `${nombrePadre} ${padre} no existe` : `Debe elegir ${nombrePadre}`);
    expect(await fila("~9")).toBeUndefined();
  });

  it("no repite códigos entre niveles ni entre hijos de distinto padre", async () => {
    const comoPadre = await crear(hijo, "~A", "X", "~B");
    expect(comoPadre.status).toBe(409);
    expect(comoPadre.body.message).toBe(`El código ~A ya existe: MOTOR (${nombrePadre})`);

    const comoHijo = await crear(raiz, "~1", "X");
    expect(comoHijo.status).toBe(409);
    expect(comoHijo.body.message).toBe(`El código ~1 ya existe: PISTONES (${nombreHijo} de ~A)`);

    expect((await crear(hijo, "~1", "X", "~B")).status).toBe(409);
  });

  it("edita un hijo sin cambiarlo de padre", async () => {
    const r = await request(app)
      .put(`/tablas/${hijo}`)
      .send({ codigo: "~1", valores: { descripcion: "ANILLOS" }, padre: "~A" });
    expect(r.status).toBe(200);
    expect(r.body).toEqual({ codigo: "~1", valores: { descripcion: "ANILLOS" }, padre: "~A" });
    expect(await fila("~1")).toEqual({ [columna]: "~1", descripcion: "ANILLOS", [columnaPadre]: "~A" });
  });

  const eliminar = (tipo: string, codigo: string, padre?: string) =>
    request(app).delete(`/tablas/${tipo}`).query({ codigo, ...(padre && { padre }) });

  it("no elimina un padre con hijos y sí cuando ya no los tiene", async () => {
    const conHijo = await eliminar(raiz, "~A");
    expect(conHijo.status).toBe(409);
    expect(conHijo.body.message).toBe(`No se puede eliminar ~A (MOTOR): está en uso. ${nombreHijo}s: 1`);
    expect(await fila("~A")).toBeDefined();

    expect((await eliminar(hijo, "~1", "~A")).status).toBe(200);
    expect((await eliminar(raiz, "~A")).status).toBe(200);
    expect(await fila("~1")).toBeUndefined();
    expect(await fila("~A")).toBeUndefined();
    // Lo demás sigue igual.
    expect(await fila("~B")).toBeDefined();
    expect(await fila("~2")).toBeDefined();
  });

  it.each([
    ["el hijo de otro padre", () => hijo, "~1", "~B"],
    ["un hijo sin indicar su padre", () => hijo, "~1", undefined],
    ["un padre desde el segundo nivel", () => hijo, "~A", "~B"],
    ["un hijo desde el primer nivel", () => raiz, "~1", undefined],
  ])("no permite eliminar %s (404)", async (_caso, tipo, codigo, padre) => {
    expect((await eliminar(tipo(), codigo, padre)).status).toBe(404);
    expect(await fila(codigo)).toBeDefined();
  });

  it.each([
    ["el hijo de otro padre", () => hijo, "~1", "~B"],
    ["un padre desde el segundo nivel", () => hijo, "~A", "~B"],
    ["un hijo desde el primer nivel", () => raiz, "~1", undefined],
  ])("no permite editar %s (404)", async (_caso, tipo, codigo, padre) => {
    const antes = await fila(codigo);
    const r = await request(app).put(`/tablas/${tipo()}`).send({ codigo, valores: { descripcion: "X" }, padre });
    expect(r.status).toBe(404);
    expect(await fila(codigo)).toEqual(antes);
  });
});
