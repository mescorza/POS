import * as dotenv from "dotenv";
import express = require("express");
import { Pool, PoolClient } from "pg";
import request = require("supertest");
import { crearTablaMaestraRouter } from "../../../src/lib/TablaMaestra/infrastructure/ExpressTablaMaestraRouter";
import { PostgresTablaMaestraRepository } from "../../../src/lib/TablaMaestra/infrastructure/PostgresTablaMaestraRepository";

dotenv.config();

/**
 * Prueba la API contra la base real sin dejar rastro: todo ocurre en una
 * transacción que se deshace (ROLLBACK) al terminar cada caso.
 */
describe("API /tablas/tipoitems", () => {
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  let client: PoolClient;
  let app: express.Express;
  /** Código de 1 carácter que no esté usado. */
  let libre: string;

  beforeEach(async () => {
    client = await pool.connect();
    await client.query("BEGIN");
    app = express();
    app.use(express.json());
    app.use(crearTablaMaestraRouter(new PostgresTablaMaestraRepository(client)));
    const usados = (await client.query("SELECT upper(tipoitems_id) AS id FROM pos.tipoitems")).rows.map((r) => r.id);
    libre = [..."ZYXWVUTSRQPONMLKJIHGFEDC0"].find((c) => !usados.includes(c)) as string;
  });

  afterEach(async () => {
    await client.query("ROLLBACK");
    client.release();
  });

  afterAll(() => pool.end());

  const consultar = (q = "", size = 100) => request(app).get("/tablas/tipoitems").query({ q, size });

  it("lista los registros ordenados por código, con la definición de la pantalla", async () => {
    const r = await consultar();
    expect(r.status).toBe(200);
    expect(r.body.definicion).toEqual({
      titulo: "MANTENCIÓN DE TIPOS DE ÍTEMS",
      etiquetaCodigo: "Código",
      largoCodigo: 1,
      campos: [{ nombre: "descripcion", etiqueta: "Nombre", largo: 100, obligatorio: true }],
    });
    expect(r.body.total).toBe(r.body.items.length);
    const codigos = r.body.items.map((i: { codigo: string }) => i.codigo);
    expect(codigos).toEqual([...codigos].sort());
  });

  it("pagina", async () => {
    const todo = await consultar();
    const r = await request(app).get("/tablas/tipoitems").query({ page: 2, size: 2 });
    expect(r.body.total).toBe(todo.body.total);
    expect(r.body.items).toEqual(todo.body.items.slice(2, 4));
  });

  it("busca sin distinguir mayúsculas y trata % como texto", async () => {
    await request(app).post("/tablas/tipoitems").send({ codigo: libre, valores: { descripcion: "Prueba Única 100%" } });
    expect((await consultar("prueba única")).body.items).toHaveLength(1);
    expect((await consultar("100%")).body.items).toHaveLength(1);
    expect((await consultar("prueba%única")).body.items).toHaveLength(0);
  });

  it("crea con el código en mayúsculas y la descripción limpia", async () => {
    const r = await request(app)
      .post("/tablas/tipoitems")
      .send({ codigo: ` ${libre.toLowerCase()} `, valores: { descripcion: "  TIPO   DE PRUEBA " } });
    expect(r.status).toBe(201);
    expect(r.body).toEqual({ codigo: libre, valores: { descripcion: "TIPO DE PRUEBA" } });
    expect((await consultar("TIPO DE PRUEBA")).body.items).toEqual([r.body]);
  });

  it("rechaza un código repetido (409) nombrando al que lo usa", async () => {
    const [primero] = (await consultar()).body.items;
    const r = await request(app)
      .post("/tablas/tipoitems")
      .send({ codigo: primero.codigo, valores: { descripcion: "OTRO" } });
    expect(r.status).toBe(409);
    expect(r.body.message).toBe(`El código ${primero.codigo} ya existe (${primero.valores.descripcion})`);
  });

  it.each([
    [{ codigo: "", valores: { descripcion: "X" } }, "Código es obligatorio"],
    [{ codigo: "ZZ", valores: { descripcion: "X" } }, "Código admite hasta 1 caracter (tiene 2)"],
    [{ codigo: "Z", valores: { descripcion: "  " } }, "Nombre es obligatorio"],
    [{ codigo: "Z", valores: { descripcion: "x".repeat(101) } }, "Nombre admite hasta 100 caracteres (tiene 101)"],
    [{}, "Código es obligatorio"],
  ])("rechaza datos inválidos (400): %#", async (cuerpo, mensaje) => {
    const r = await request(app).post("/tablas/tipoitems").send(cuerpo);
    expect(r.status).toBe(400);
    expect(r.body.message).toBe(mensaje);
  });

  it("edita sólo la descripción del registro indicado", async () => {
    const antes = (await consultar()).body.items;
    const [primero, ...resto] = antes;
    const r = await request(app)
      .put("/tablas/tipoitems")
      .send({ codigo: primero.codigo, valores: { descripcion: "DESCRIPCION EDITADA" } });
    expect(r.status).toBe(200);
    expect((await consultar()).body.items).toEqual([
      { codigo: primero.codigo, valores: { descripcion: "DESCRIPCION EDITADA" } },
      ...resto,
    ]);
  });

  it("responde 404 al editar un código inexistente, sin crearlo", async () => {
    const r = await request(app).put("/tablas/tipoitems").send({ codigo: libre, valores: { descripcion: "X" } });
    expect(r.status).toBe(404);
    expect((await consultar(libre)).body.items.map((i: { codigo: string }) => i.codigo)).not.toContain(libre);
  });

  it.each(["noexiste", "constructor", "proveedor"])("no expone otras tablas (404): %s", async (tipo) => {
    expect((await request(app).get(`/tablas/${tipo}`)).status).toBe(404);
  });
});
