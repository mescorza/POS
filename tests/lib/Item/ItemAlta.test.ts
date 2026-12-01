import * as dotenv from "dotenv";
import express = require("express");
import { Pool, PoolClient } from "pg";
import request = require("supertest");
import { crearItemRouter } from "../../../src/lib/Item/infrastructure/ExpressItemRouter";
import { PostgresItemRepository } from "../../../src/lib/Item/infrastructure/PostgresItemRepository";
import { ID, insertarItem, sinSecuencia } from "./itemDePrueba";

dotenv.config();

/**
 * Alta de ítems contra la base real sin dejar rastro: todo ocurre en una
 * transacción que se deshace (ROLLBACK) y sin consumir la secuencia de item_id.
 */
describe("API POST /items", () => {
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  let client: PoolClient;
  let app: express.Express;
  let proveedor: number;
  let otroProveedor: number;

  beforeEach(async () => {
    client = await pool.connect();
    await client.query("BEGIN");
    app = express();
    app.use(crearItemRouter(new PostgresItemRepository(sinSecuencia(client, ID + 100))));
    [proveedor, otroProveedor] = (
      await client.query("SELECT proveedor_id FROM pos.proveedor ORDER BY 1 LIMIT 2")
    ).rows.map((r) => r.proveedor_id);
    await client.query(
      `INSERT INTO pos.familia (familia_id, familia_padre_id, descripcion) VALUES
       ('~F', NULL, 'FAMILIA F'), ('~G', NULL, 'FAMILIA G'), ('~S', '~F', 'SUBFAMILIA DE F')`
    );
    await client.query("INSERT INTO pos.tipoitems (tipoitems_id, descripcion) VALUES ('^', 'TIPO PRUEBA')");
  });

  afterEach(async () => {
    await client.query("ROLLBACK");
    client.release();
  });

  afterAll(() => pool.end());

  const minimo = (cambios: Record<string, unknown> = {}) => ({
    codItem1: "z9z",
    codItem2: "5",
    descripcion: "ITEM NUEVO",
    codEmpresa: "zznuevo-1",
    proveedorId: String(proveedor),
    codProveedor: "nuevo-cod",
    tipoItem: "^",
    ...cambios,
  });

  const crear = (valores: unknown, usuario: unknown = "prueba") =>
    request(app).post("/items").send({ valores, usuario });

  const deprueba = async () =>
    (await client.query("SELECT to_jsonb(i) AS f FROM pos.item i WHERE item_id >= $1 ORDER BY item_id", [ID])).rows.map(
      (r) => r.f
    );

  /** El alta se rechaza con ese estado y mensaje, y no se inserta nada. */
  const rechaza = async (valores: unknown, mensaje: RegExp | string, status = 400) => {
    const antes = await deprueba();
    const r = await crear(valores);
    expect(r.body.message).toMatch(mensaje);
    expect(r.status).toBe(status);
    expect(await deprueba()).toEqual(antes);
  };

  it("crea con lo mínimo: códigos del usuario, valores por defecto y columnas sin pantalla", async () => {
    const r = await crear(minimo(), "usuario.de.nombre.largo");
    expect(r.status).toBe(201);
    expect(r.body).toMatchObject({
      id: ID + 100,
      codItem1: "Z9Z",
      codItem2: "005",
      descripcion: "ITEM NUEVO",
      codEmpresa: "ZZNUEVO-1",
      codProveedor: "NUEVO-COD",
      estado: { codigo: "V" },
      seriado: { codigo: "0" },
      controlaSaldos: { codigo: "0" },
      costoPromedio: 0,
      fechaCosto: "",
      stockMinimo: null,
    });

    const codigoProveedor = (
      await client.query("SELECT btrim(codproveedor) AS c FROM pos.proveedor WHERE proveedor_id = $1", [proveedor])
    ).rows[0].c;
    const [fila] = await deprueba();
    expect(fila).toMatchObject({
      coditem1: "Z9Z",
      coditem2: 5,
      proveedor_id: proveedor,
      tipoitem: "^",
      fabricante: codigoProveedor.padEnd(10),
      coduniversal: "",
      unidadmedida: "",
      codigomonea: "00",
      grupo: "999",
      subgrupo: null,
      fechacosto: "1900-01-01T00:00:00",
      cuentacontable: 0,
      preciovta2: 0,
      cantidadmovbodega: 0,
      totalmoveliminados: 0,
      fechaultimomov: "1900-01-01T00:00:00",
      indexistencia: "0",
      preciocosto: 0,
      codigouniversal: null,
      codfamila: "",
      peso: null,
      usuarioultmmodificacion: "usuario.de.nomb",
    });
    const hoy = (await client.query("SELECT to_char(CURRENT_DATE, 'YYYY-MM-DD') AS d")).rows[0].d;
    expect(fila.fechacreacion).toBe(`${hoy}T00:00:00`);
    expect(fila.fechaultmmodificacion).not.toBeNull();
  });

  it("graba todos los campos de las dos pantallas", async () => {
    const r = await crear(
      minimo({
        estado: "I",
        itemWeb: "s",
        codUniversal: "u-9",
        origen: "bra",
        peso: "1,5",
        alto: 0,
        largo: "2",
        ancho: "3",
        rotLogistica: "b",
        familia: "~f",
        subfamilia: "~s",
        procedencia: "n",
        stockMinimo: "1",
        stockMaximo: "10",
        seriado: "1",
        diasReposicion: "7",
        lealtadComercial: "n",
        gravadoIva: "s",
      })
    );
    expect(r.status).toBe(201);
    expect((await deprueba())[0]).toMatchObject({
      codestado: "I",
      indweb: "S",
      codigouniversal: "U-9",
      origen: "BRA",
      peso: 1.5,
      altura: 0,
      largo: 2,
      ancho: 3,
      nivelrotacion: "B",
      codfamila: "~F",
      codsubfamilia: "~S",
      indprocedencia: "N",
      stockminimo: 1,
      stockmaximo: 10,
      indseriado: "1",
      tiemporeposicion: 7,
      lealtadcomercial: "N",
      afectoiva: "S",
    });
  });

  it("exige el Código Ítem y los campos obligatorios", async () => {
    await rechaza(minimo({ codItem1: "" }), "Código Ítem es obligatorio");
    await rechaza(minimo({ codItem2: undefined }), "Código Ítem es obligatorio");
    for (const codItem1 of ["16", "ABCD", "A-1"]) await rechaza(minimo({ codItem1 }), "3 letras o números");
    for (const codItem2 of ["0", "1000", "1a", "1.5"]) await rechaza(minimo({ codItem2 }), "de 1 a 999");
    await rechaza(minimo({ descripcion: " " }), "Desc. Corta es obligatorio");
    await rechaza(minimo({ codEmpresa: "" }), "Código Empresa es obligatorio");
    await rechaza(minimo({ proveedorId: "" }), "Debe elegir un Proveedor");
    await rechaza(minimo({ codProveedor: undefined }), "Cod. Proveed. es obligatorio");
    await rechaza(minimo({ tipoItem: "" }), "Tipo de Ítem es obligatorio");
  });

  it("aplica las mismas reglas que la modificación", async () => {
    await rechaza(minimo({ estado: "E" }), "Estado admite");
    await rechaza(minimo({ peso: "-1" }), "Peso debe ser un número");
    await rechaza(minimo({ proveedorId: "2147483000" }), "Proveedor elegido no existe");
    await rechaza(minimo({ origen: "~X" }), "Origen ~X no existe");
    await rechaza(minimo({ subfamilia: "~S" }), "Debe elegir la Familia");
    await rechaza(minimo({ familia: "~G", subfamilia: "~S" }), "no existe en la Familia ~G");
    await rechaza(minimo({ stockMinimo: "5", stockMaximo: "1" }), "no puede ser menor");
  });

  it("no acepta campos que no se digitan", async () => {
    for (const campo of ["id", "item_id", "costoPromedio", "fechaIncorporacion", "controlaSaldos"]) {
      await rechaza(minimo({ [campo]: "1" }), "no se puede grabar");
    }
  });

  it("rechaza (409) un Código Ítem que ya existe", async () => {
    await insertarItem(client, proveedor, ID, { coditem2: 5, codempresa: "ZZOTRO" });
    await rechaza(minimo(), "El ítem Z9Z-005 ya existe", 409);
  });

  it("rechaza (409) un Código Empresa o un Cod. Proveed. repetidos", async () => {
    await insertarItem(client, proveedor, ID, { codempresa: "ZZNUEVO-1", codigofabrica: "OTRO" });
    await rechaza(minimo(), "ZZNUEVO-1 ya lo usa el ítem Z9Z-007", 409);
    await rechaza(minimo({ codEmpresa: "ZZLIBRE", codProveedor: "otro" }), "del mismo proveedor", 409);
    const r = await crear(minimo({ codEmpresa: "ZZLIBRE", codProveedor: "otro", proveedorId: otroProveedor }));
    expect(r.status).toBe(201);
  });

  it("responde 409 si otro usuario graba el mismo código a la vez", async () => {
    await insertarItem(client, proveedor, ID, { coditem2: 5, codempresa: "ZZOTRO" });
    const repository = new PostgresItemRepository(sinSecuencia(client, ID + 100));
    // Como si la revisión previa no lo hubiera visto: decide el índice único.
    repository.existeCodigoItem = async () => false;
    const sinRevision = express();
    sinRevision.use(crearItemRouter(repository));
    await client.query("SAVEPOINT antes");
    const r = await request(sinRevision).post("/items").send({ valores: minimo(), usuario: "prueba" });
    await client.query("ROLLBACK TO SAVEPOINT antes");
    expect(r.status).toBe(409);
    expect(r.body.message).toBe("El ítem Z9Z-005 ya existe");
  });

  it("responde 400 sin usuario o sin datos", async () => {
    expect((await crear(minimo(), "")).status).toBe(400);
    expect((await crear(undefined)).status).toBe(400);
    expect((await crear([])).status).toBe(400);
  });
});
