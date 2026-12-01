import * as dotenv from "dotenv";
import express = require("express");
import { Pool, PoolClient } from "pg";
import request = require("supertest");
import { crearItemRouter } from "../../../src/lib/Item/infrastructure/ExpressItemRouter";
import { PostgresItemRepository } from "../../../src/lib/Item/infrastructure/PostgresItemRepository";
import { ID, insertarItem, sinSecuencia } from "./itemDePrueba";

dotenv.config();

/** Descripción extendida contra la base real, en una transacción que se deshace. */
describe("API /items/:id/descripcion-extendida", () => {
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  let client: PoolClient;
  let app: express.Express;

  beforeEach(async () => {
    client = await pool.connect();
    await client.query("BEGIN");
    app = express();
    app.use(crearItemRouter(new PostgresItemRepository(sinSecuencia(client, ID + 100))));
    const proveedor = (await client.query("SELECT proveedor_id FROM pos.proveedor ORDER BY 1 LIMIT 1")).rows[0]
      .proveedor_id;
    await client.query("INSERT INTO pos.tipoitems (tipoitems_id, descripcion) VALUES ('~', 'TIPO PRUEBA')");
    await insertarItem(client, proveedor, ID);
  });

  afterEach(async () => {
    delete process.env.ITEM_DESC_EXT_MAX_LINEAS;
    await client.query("ROLLBACK");
    client.release();
  });

  afterAll(() => pool.end());

  const url = `/items/${ID}/descripcion-extendida`;
  const guardar = (lineas: unknown, usuario: unknown = "prueba") => request(app).put(url).send({ lineas, usuario });
  const grabadas = async () =>
    (
      await client.query("SELECT nro_linea, descripcion FROM pos.item_desc_larga WHERE item_id = $1 ORDER BY nro_linea", [
        ID,
      ])
    ).rows;

  it("un ítem sin texto devuelve la lista vacía y el máximo (20)", async () => {
    const r = await request(app).get(url);
    expect(r.status).toBe(200);
    expect(r.body).toEqual({ lineas: [], maxLineas: 20 });
    expect((await request(app).get(`/items/${ID}`)).body.lineasDescExtendida).toBe(0);
  });

  it("graba las líneas numeradas desde 1 y las devuelve en orden", async () => {
    const r = await guardar(["PRIMERA", "", "TERCERA con minúsculas"]);
    expect(r.status).toBe(200);
    expect(r.body.lineas).toEqual(["PRIMERA", "", "TERCERA con minúsculas"]);
    expect(await grabadas()).toEqual([
      { nro_linea: 1, descripcion: "PRIMERA" },
      { nro_linea: 2, descripcion: "" },
      { nro_linea: 3, descripcion: "TERCERA con minúsculas" },
    ]);
    expect((await request(app).get(url)).body.lineas).toEqual(["PRIMERA", "", "TERCERA con minúsculas"]);
    expect((await request(app).get(`/items/${ID}`)).body.lineasDescExtendida).toBe(3);
  });

  it("reemplaza lo anterior, también con los mismos números de línea", async () => {
    await guardar(["A", "B", "C"]);
    const r = await guardar(["X", "Y"]);
    expect(r.status).toBe(200);
    expect(await grabadas()).toEqual([
      { nro_linea: 1, descripcion: "X" },
      { nro_linea: 2, descripcion: "Y" },
    ]);
  });

  it("quita espacios al final de cada línea y las líneas vacías del final", async () => {
    const r = await guardar(["  con sangría   ", "", "   ", ""]);
    expect(r.body.lineas).toEqual(["  con sangría"]);
    expect(await grabadas()).toHaveLength(1);
  });

  it("una lista vacía borra la descripción", async () => {
    await guardar(["A", "B"]);
    const r = await guardar([]);
    expect(r.status).toBe(200);
    expect(await grabadas()).toEqual([]);
  });

  it("anota quién y cuándo modificó el ítem", async () => {
    await client.query("UPDATE pos.item SET usuarioultmmodificacion = 'otro' WHERE item_id = $1", [ID]);
    await guardar(["A"], "marco");
    const f = (await client.query("SELECT usuarioultmmodificacion u FROM pos.item WHERE item_id = $1", [ID])).rows[0];
    expect(f.u).toBe("marco");
  });

  it("rechaza (400) lo que no es una lista de líneas válidas", async () => {
    const casos: [unknown, RegExp][] = [
      [undefined, /lista de textos/],
      ["texto", /lista de textos/],
      [[1], /lista de textos/],
      [["a\nb"], /línea 1 no puede tener saltos/],
      [["ok", "x".repeat(101)], /línea 2 supera los 100/],
      [Array.from({ length: 21 }, (_, i) => `L${i + 1}`), /hasta 20 líneas/],
    ];
    for (const [lineas, mensaje] of casos) {
      const r = await guardar(lineas);
      expect(r.status).toBe(400);
      expect(r.body.message).toMatch(mensaje);
    }
    expect(await grabadas()).toEqual([]);
    expect((await guardar(["A"], "")).status).toBe(400);
  });

  it("acepta exactamente 20 líneas de 100 caracteres", async () => {
    const lineas = Array.from({ length: 20 }, (_, i) => String(i).padStart(2, "0").padEnd(100, "x"));
    expect((await guardar(lineas)).status).toBe(200);
    expect(await grabadas()).toHaveLength(20);
  });

  it("el máximo es paramétrico (ITEM_DESC_EXT_MAX_LINEAS)", async () => {
    process.env.ITEM_DESC_EXT_MAX_LINEAS = "3";
    expect((await request(app).get(url)).body.maxLineas).toBe(3);
    expect((await guardar(["1", "2", "3"])).status).toBe(200);
    const r = await guardar(["1", "2", "3", "4"]);
    expect(r.status).toBe(400);
    expect(r.body.message).toMatch(/hasta 3 líneas/);
  });

  it("responde 404 si el ítem no existe y 400 si el id no es válido", async () => {
    const otro = `/items/${ID + 1}/descripcion-extendida`;
    expect((await request(app).get(otro)).status).toBe(404);
    expect((await request(app).put(otro).send({ lineas: ["A"], usuario: "p" })).status).toBe(404);
    expect((await request(app).get("/items/abc/descripcion-extendida")).status).toBe(400);
  });
});
