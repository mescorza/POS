import * as dotenv from "dotenv";
import express = require("express");
import { Pool, PoolClient } from "pg";
import request = require("supertest");
import { crearItemRouter } from "../../../src/lib/Item/infrastructure/ExpressItemRouter";
import { PostgresItemRepository } from "../../../src/lib/Item/infrastructure/PostgresItemRepository";
import { ID, insertarItem } from "./itemDePrueba";

dotenv.config();

/**
 * Prueba la API contra la base real sin dejar rastro: los ítems de prueba se
 * insertan en una transacción que se deshace (ROLLBACK) al terminar cada caso.
 */
describe("API /items", () => {
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  let client: PoolClient;
  let app: express.Express;
  let proveedor: { proveedor_id: number; codproveedor: string; razonsocial: string };

  const insertar = (id: number, cambios: Record<string, unknown> = {}) =>
    insertarItem(client, proveedor.proveedor_id, id, cambios);

  beforeEach(async () => {
    client = await pool.connect();
    await client.query("BEGIN");
    app = express();
    app.use(crearItemRouter(new PostgresItemRepository(client)));
    proveedor = (
      await client.query(
        "SELECT proveedor_id, btrim(codproveedor) AS codproveedor, btrim(razonsocial) AS razonsocial FROM pos.proveedor ORDER BY 1 LIMIT 1"
      )
    ).rows[0];
  });

  afterEach(async () => {
    await client.query("ROLLBACK");
    client.release();
  });

  afterAll(() => pool.end());

  const buscar = (q = "", page = 1, size = 15) => request(app).get("/items").query({ q, page, size });
  const ids = (r: request.Response) => r.body.items.map((i: { id: number }) => i.id);

  it("lista ordenado por código de ítem y pagina", async () => {
    const uno = await buscar("", 1, 4);
    expect(uno.status).toBe(200);
    expect(uno.body.total).toBeGreaterThan(4);
    const dos = await buscar("", 2, 2);
    expect(dos.body.items).toEqual(uno.body.items.slice(2, 4));
    const codigos = uno.body.items.map((i: { codigoItem: string }) => i.codigoItem);
    expect(codigos).toEqual([...codigos].sort());
  });

  it("informa el total aunque la página no exista, con y sin búsqueda", async () => {
    await insertar(ID);
    const sin = await buscar("", 999999, 15);
    expect(sin.body.items).toEqual([]);
    expect(sin.body.total).toBe((await buscar()).body.total);
    const con = await buscar("Z9Z-7", 9, 15);
    expect(con.body).toMatchObject({ items: [], total: 1 });
  });

  it("busca por Código Ítem completo o por su primera parte", async () => {
    await insertar(ID);
    await insertar(ID + 1, { coditem2: 8, codempresa: "ZZPRUEBA-2" });
    const exacto = await buscar("z9z-007");
    expect(exacto.body.items).toEqual([
      {
        id: ID,
        codigoItem: "Z9Z-007",
        codEmpresa: "ZZPRUEBA-1",
        descripcion: "PIEZA DE PRUEBA 100%",
        proveedor: proveedor.codproveedor,
        estado: { codigo: "V", descripcion: "Vigente" },
      },
    ]);
    expect(ids(await buscar("Z9Z-"))).toEqual([ID, ID + 1]);
  });

  it("busca por Código Empresa, dejando primero la coincidencia exacta", async () => {
    await insertar(ID, { codempresa: "AAA-ZZPRUEBA" });
    await insertar(ID + 1, { coditem2: 8, codempresa: "ZZPRUEBA" });
    await insertar(ID + 2, { coditem2: 9, codempresa: "ZZPRUEBA-B" });
    expect(ids(await buscar("zzprueba"))).toEqual([ID + 1, ID + 2, ID]);
  });

  it("busca por Descripción y trata % y _ como texto", async () => {
    await insertar(ID, { descripcion: "QWXZ 100% UNICA" });
    expect(ids(await buscar("qwxz 100%"))).toEqual([ID]);
    expect(ids(await buscar("QWXZ%UNICA"))).toEqual([]);
    expect(ids(await buscar("QWX_ 100"))).toEqual([]);
  });

  it("entrega la ficha con las columnas asignadas a cada campo", async () => {
    await insertar(ID);
    const r = await request(app).get(`/items/${ID}`);
    expect(r.status).toBe(200);
    expect(r.body).toEqual({
      id: ID,
      codItem1: "Z9Z",
      codItem2: "007",
      fechaIncorporacion: "12/12/2006",
      descripcion: "PIEZA DE PRUEBA 100%",
      estado: { codigo: "V", descripcion: "Vigente" },
      itemWeb: { codigo: "S", descripcion: "Sí" },
      codEmpresa: "ZZPRUEBA-1",
      codUniversal: "1647868480",
      proveedor: { codigo: proveedor.codproveedor, descripcion: proveedor.razonsocial },
      proveedorId: proveedor.proveedor_id,
      codProveedor: "D695   264",
      origen: { codigo: "~~", descripcion: "" },
      aplicacion: { codigo: "~1", descripcion: "" },
      peso: 1.25,
      alto: 2,
      largo: 3,
      ancho: 4,
      tipoItem: { codigo: "~", descripcion: "" },
      rotLogistica: { codigo: "M", descripcion: "Media" },
      familia: { codigo: "", descripcion: "" },
      subfamilia: { codigo: "", descripcion: "" },
      procedencia: { codigo: "S", descripcion: "Sin Corrección" },
      stockMinimo: 2,
      stockMaximo: 9.5,
      fechaCosto: "",
      costoPromedio: 16092,
      controlaSaldos: { codigo: "1", descripcion: "" },
      seriado: { codigo: "0", descripcion: "No" },
      diasReposicion: 15,
      lealtadComercial: { codigo: "N", descripcion: "No" },
      gravadoIva: { codigo: "S", descripcion: "Sí" },
      lineasDescExtendida: 0,
    });
  });

  it("toma las descripciones de las tablas, y la sub-familia según su familia", async () => {
    await client.query(
      `INSERT INTO pos.familia (familia_id, familia_padre_id, descripcion)
       VALUES ('~F', NULL, 'FAMILIA PRUEBA'), ('~S', '~F', 'SUBFAMILIA PRUEBA')`
    );
    await client.query("INSERT INTO pos.aplicacion (aplicacion_id, descripcion) VALUES ('~1', 'APLICACION PRUEBA')");
    await insertar(ID, { codfamila: "~F", codsubfamilia: "~S" });
    await insertar(ID + 1, { coditem2: 8, codfamila: "999", codsubfamilia: "~S" });

    const propia = (await request(app).get(`/items/${ID}`)).body;
    expect(propia.familia).toEqual({ codigo: "~F", descripcion: "FAMILIA PRUEBA" });
    expect(propia.subfamilia).toEqual({ codigo: "~S", descripcion: "SUBFAMILIA PRUEBA" });
    expect(propia.aplicacion).toEqual({ codigo: "~1", descripcion: "APLICACION PRUEBA" });

    const ajena = (await request(app).get(`/items/${ID + 1}`)).body;
    expect(ajena.subfamilia).toEqual({ codigo: "~S", descripcion: "" });
  });

  it("responde 404 si no existe y 400 si el id no es válido", async () => {
    expect((await request(app).get(`/items/${ID}`)).status).toBe(404);
    for (const id of ["abc", "0", "1.5", "9999999999"]) {
      expect((await request(app).get(`/items/${id}`)).status).toBe(400);
    }
  });

  it("responde 503 sin base de datos", async () => {
    const sinBase = express();
    sinBase.use(crearItemRouter(null));
    expect((await request(sinBase).get("/items")).status).toBe(503);
  });
});
