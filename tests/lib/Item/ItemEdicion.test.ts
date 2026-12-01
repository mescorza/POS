import * as dotenv from "dotenv";
import express = require("express");
import { Pool, PoolClient } from "pg";
import request = require("supertest");
import { crearItemRouter } from "../../../src/lib/Item/infrastructure/ExpressItemRouter";
import { PostgresItemRepository } from "../../../src/lib/Item/infrastructure/PostgresItemRepository";
import { ID, insertarItem } from "./itemDePrueba";

dotenv.config();

/**
 * Modificación de ítems contra la base real sin dejar rastro: sólo se tocan
 * ítems de prueba, dentro de una transacción que se deshace (ROLLBACK).
 */
describe("API PATCH /items/:id", () => {
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  let client: PoolClient;
  let app: express.Express;
  let proveedor: number;
  let otroProveedor: number;

  beforeEach(async () => {
    client = await pool.connect();
    await client.query("BEGIN");
    app = express();
    app.use(crearItemRouter(new PostgresItemRepository(client)));
    [proveedor, otroProveedor] = (
      await client.query("SELECT proveedor_id FROM pos.proveedor ORDER BY 1 LIMIT 2")
    ).rows.map((r) => r.proveedor_id);
    await client.query(
      `INSERT INTO pos.familia (familia_id, familia_padre_id, descripcion) VALUES
       ('~F', NULL, 'FAMILIA F'), ('~G', NULL, 'FAMILIA G'), ('~S', '~F', 'SUBFAMILIA DE F')`
    );
    await client.query("INSERT INTO pos.origen (origen_id, descripcion) VALUES ('~O', 'ORIGEN PRUEBA')");
    await client.query("INSERT INTO pos.tipoitems (tipoitems_id, descripcion) VALUES ('^', 'TIPO PRUEBA')");
    await client.query("INSERT INTO pos.aplicacion (aplicacion_id, descripcion) VALUES ('~A', 'APLICACION PRUEBA')");
    await insertarItem(client, proveedor, ID);
  });

  afterEach(async () => {
    await client.query("ROLLBACK");
    client.release();
  });

  afterAll(() => pool.end());

  const modificar = (cambios: unknown, id = ID, usuario: unknown = "prueba") =>
    request(app).patch(`/items/${id}`).send({ cambios, usuario });

  const fila = async (id = ID) =>
    (await client.query("SELECT to_jsonb(i) AS f FROM pos.item i WHERE item_id = $1", [id])).rows[0].f;

  /** Columnas que difieren, sin la marca de modificación. */
  const diferencias = (a: Record<string, unknown>, b: Record<string, unknown>) =>
    Object.fromEntries(
      Object.keys(b)
        .filter((k) => !k.includes("ultmmodificacion") && JSON.stringify(a[k]) !== JSON.stringify(b[k]))
        .map((k) => [k, b[k]])
    );

  /** El cambio se rechaza con ese estado y mensaje, y el ítem queda igual. */
  const rechaza = async (cambios: unknown, mensaje: RegExp | string, status = 400) => {
    const antes = await fila();
    const r = await modificar(cambios);
    expect(r.body.message).toMatch(mensaje);
    expect(r.status).toBe(status);
    expect(await fila()).toEqual(antes);
  };

  it("graba sólo lo que cambia y anota quién y cuándo", async () => {
    const antes = await fila();
    const r = await modificar({ descripcion: "  Disco  nuevo " }, ID, "usuario.de.nombre.largo");
    expect(r.status).toBe(200);
    expect(r.body.descripcion).toBe("Disco  nuevo");

    const despues = await fila();
    expect(diferencias(antes, despues)).toEqual({ descripcion: "Disco  nuevo" });
    expect(despues.usuarioultmmodificacion).toBe("usuario.de.nomb");
    expect(despues.fechaultmmodificacion).not.toBeNull();
  });

  it("graba cada campo en su columna", async () => {
    const antes = await fila();
    const r = await modificar({
      descripcion: "OTRA",
      estado: "o",
      itemWeb: "N",
      codEmpresa: "zzotro-9",
      codUniversal: "u-1",
      proveedorId: otroProveedor,
      codProveedor: "cod-nuevo",
      origen: "~o",
      aplicacion: "~a",
      peso: "2,5",
      alto: "7",
      largo: "8.25",
      ancho: 9,
      tipoItem: "^",
      rotLogistica: "a",
      familia: "~f",
      subfamilia: "~s",
      procedencia: "i",
      stockMinimo: "3",
      stockMaximo: "30",
      seriado: "1",
      diasReposicion: "45",
      lealtadComercial: "S",
      gravadoIva: "N",
    });
    expect(r.status).toBe(200);
    expect(diferencias(antes, await fila())).toEqual({
      descripcion: "OTRA",
      codestado: "O",
      indweb: "N",
      codempresa: "ZZOTRO-9",
      codigouniversal: "U-1",
      proveedor_id: otroProveedor,
      codigofabrica: "COD-NUEVO",
      origen: "~O",
      codigoaplicacion: "~A",
      peso: 2.5,
      altura: 7,
      largo: 8.25,
      ancho: 9,
      tipoitem: "^",
      nivelrotacion: "A",
      codfamila: "~F",
      codsubfamilia: "~S",
      indprocedencia: "I",
      stockminimo: 3,
      stockmaximo: 30,
      indseriado: "1",
      tiemporeposicion: 45,
      lealtadcomercial: "S",
      afectoiva: "N",
    });
  });

  it("deja vaciar los campos opcionales", async () => {
    const r = await modificar({
      codUniversal: " ",
      origen: "",
      aplicacion: "",
      peso: "",
      stockMinimo: null,
      itemWeb: "",
      procedencia: "",
      rotLogistica: "",
    });
    expect(r.status).toBe(200);
    expect(await fila()).toMatchObject({
      codigouniversal: null,
      origen: "",
      codigoaplicacion: "",
      peso: null,
      stockminimo: null,
      indweb: "",
      indprocedencia: "",
      nivelrotacion: "",
    });
  });

  it("no reescribe lo que vuelve igual, aunque venga de datos que hoy no pasarían", async () => {
    const antes = await fila();
    const r = await modificar({
      aplicacion: "~1",
      origen: "~~",
      tipoItem: "~",
      codProveedor: "D695   264",
      peso: "1,25",
      estado: "V",
    });
    expect(r.status).toBe(200);
    expect(await fila()).toEqual(antes);
  });

  it("modifica otros campos de un ítem con datos antiguos inválidos", async () => {
    await insertarItem(client, proveedor, ID + 1, {
      coditem2: 8,
      codestado: "E",
      stockminimo: 5,
      stockmaximo: 1,
      codsubfamilia: "999",
    });
    // Mismo Código Empresa y Cod. Proveed. que el ítem ID: duplicados heredados.
    const r = await modificar({ descripcion: "CORREGIDA", estado: "E" }, ID + 1);
    expect(r.status).toBe(200);
    expect(r.body.estado.codigo).toBe("E");
  });

  it("exige los campos obligatorios", async () => {
    await rechaza({ descripcion: "  " }, "Desc. Corta es obligatorio");
    await rechaza({ codEmpresa: "" }, "Código Empresa es obligatorio");
    await rechaza({ codProveedor: "" }, "Cod. Proveed. es obligatorio");
    await rechaza({ tipoItem: "" }, "Tipo de Ítem es obligatorio");
    await rechaza({ proveedorId: null }, "Debe elegir un Proveedor");
  });

  it("controla largos, números y valores permitidos", async () => {
    await rechaza({ descripcion: "X".repeat(41) }, "hasta 40 caracteres");
    await rechaza({ codEmpresa: "X".repeat(21) }, "hasta 20 caracteres");
    for (const peso of ["-1", "abc", "1,234", "1.000,5", "1000000", "1e3"]) {
      await rechaza({ peso }, "Peso debe ser un número");
    }
    await rechaza({ diasReposicion: "1,5" }, "número entero");
    await rechaza({ estado: "E" }, "Estado admite: V, O, I");
    await rechaza({ estado: "" }, "Estado admite");
    await rechaza({ seriado: "" }, "Seriado admite");
    await rechaza({ itemWeb: "X" }, "Item WEB admite");
    await rechaza({ descripcion: { a: 1 } }, "valor inválido");
  });

  it("no deja modificar los códigos de ítem ni campos que no son de la pantalla", async () => {
    for (const campo of ["codItem1", "codItem2", "costoPromedio", "fechaCosto", "controlaSaldos", "toString"]) {
      await rechaza({ [campo]: "1" }, "no se puede modificar");
    }
  });

  it("no graba nada si alguno de los cambios es inválido", async () => {
    await rechaza({ descripcion: "VALIDA", peso: "abc" }, "Peso");
  });

  it("exige que los códigos y el proveedor existan", async () => {
    await rechaza({ origen: "~X" }, "Origen ~X no existe");
    await rechaza({ tipoItem: "?" }, "Tipo de Ítem ? no existe");
    await rechaza({ aplicacion: "~X" }, "Cod.Aplicación ~X no existe");
    await rechaza({ familia: "~S" }, "Familia ~S no existe");
    await rechaza({ proveedorId: 2147483000 }, "El Proveedor elegido no existe");
  });

  it("exige que la sub-familia sea de la familia", async () => {
    await rechaza({ subfamilia: "~S" }, "Debe elegir la Familia");
    await rechaza({ familia: "~G", subfamilia: "~S" }, "Sub-Familia ~S no existe en la Familia ~G");
    expect((await modificar({ familia: "~F", subfamilia: "~S" })).status).toBe(200);
    await rechaza({ familia: "~G" }, "no existe en la Familia ~G");
    await rechaza({ familia: "" }, "Debe elegir la Familia");
    expect((await modificar({ familia: "~G", subfamilia: "" })).status).toBe(200);
  });

  it("no acepta un Stock Máximo menor que el Mínimo", async () => {
    await rechaza({ stockMaximo: "1" }, "no puede ser menor");
    await rechaza({ stockMinimo: "10" }, "no puede ser menor");
    expect((await modificar({ stockMinimo: "10", stockMaximo: "10" })).status).toBe(200);
  });

  it("rechaza (409) un Código Empresa que usa otro ítem", async () => {
    await insertarItem(client, otroProveedor, ID + 1, { coditem2: 8, codempresa: "ZZPRUEBA-2" });
    await rechaza({ codEmpresa: "zzprueba-2" }, "ZZPRUEBA-2 ya lo usa el ítem Z9Z-008", 409);
  });

  it("rechaza (409) un Cod. Proveed. repetido en el mismo proveedor", async () => {
    await insertarItem(client, proveedor, ID + 1, { coditem2: 8, codigofabrica: "REPETIDO" });
    await insertarItem(client, otroProveedor, ID + 2, { coditem2: 9, codigofabrica: "AJENO" });
    await rechaza({ codProveedor: "repetido" }, "ya lo usa el ítem Z9Z-008 del mismo proveedor", 409);
    // En otro proveedor el mismo código no molesta...
    expect((await modificar({ codProveedor: "AJENO" })).status).toBe(200);
    // ...hasta que el ítem se pasa a ese proveedor.
    await rechaza({ proveedorId: otroProveedor }, "ya lo usa el ítem Z9Z-009", 409);
  });

  it("eliminar es lógico: pasa a Inactivo (I) y se reactiva como Vigente (V), sin tocar el resto", async () => {
    const antes = await fila();
    const r = await modificar({ estado: "I" });
    expect(r.status).toBe(200);
    expect(r.body.estado).toEqual({ codigo: "I", descripcion: "Inactivo" });
    expect(await diferencias(antes, await fila())).toEqual({ codestado: "I" });
    expect(await client.query("SELECT 1 FROM pos.item WHERE item_id = $1", [ID])).toHaveProperty("rowCount", 1);

    expect((await modificar({ estado: "V" })).body.estado.codigo).toBe("V");
    expect(await diferencias(antes, await fila())).toEqual({});
  });

  it("responde 404 si el ítem no existe y 400 si falta el usuario o los cambios", async () => {
    expect((await modificar({ descripcion: "X" }, ID + 50)).status).toBe(404);
    expect((await modificar({ descripcion: "X" }, ID, " ")).status).toBe(400);
    expect((await modificar(undefined)).status).toBe(400);
    expect((await modificar([])).status).toBe(400);
  });
});
