import * as dotenv from "dotenv";
import express = require("express");
import { Pool, PoolClient } from "pg";
import request = require("supertest");
import { definiciones, TablaDefinicion } from "../../../src/lib/TablaMaestra/domain/TablaDefinicion";
import { crearTablaMaestraRouter } from "../../../src/lib/TablaMaestra/infrastructure/ExpressTablaMaestraRouter";
import { PostgresTablaMaestraRepository } from "../../../src/lib/TablaMaestra/infrastructure/PostgresTablaMaestraRepository";

dotenv.config();

/**
 * Recorre TODAS las tablas del mantenedor genérico contra la base real, dentro de
 * una transacción que se deshace (ROLLBACK): no deja datos.
 */
const pool = new Pool({ connectionString: process.env.DATABASE_URL });
let client: PoolClient;
let app: express.Express;

beforeEach(async () => {
  client = await pool.connect();
  await client.query("BEGIN");
  app = express();
  app.use(express.json());
  app.use(crearTablaMaestraRouter(new PostgresTablaMaestraRepository(client)));
});

afterEach(async () => {
  await client.query("ROLLBACK");
  client.release();
});

afterAll(() => pool.end());

/** Primer código sin usar, del largo máximo de la columna. */
async function codigoLibre(def: TablaDefinicion): Promise<string> {
  const r = await client.query(`SELECT upper(btrim(${def.columnaCodigo})) AS id FROM ${def.tabla}`);
  const usados = new Set(r.rows.map((x) => x.id));
  const libre = [..."ZYXWVUTSRQPONMLKJIHGFEDC"].map((c) => c.repeat(def.largoCodigo)).find((c) => !usados.has(c));
  return libre as string;
}

const valoresDePrueba = (def: TablaDefinicion, marca: string) =>
  Object.fromEntries(def.campos.map((c) => [c.nombre, c.entero ? "30" : marca.slice(0, c.largo)]));

const buscar = async (def: TablaDefinicion, codigo: string, padre = "") => {
  const r = await request(app).get(`/tablas/${def.tipo}`).query({ q: codigo, size: 100, padre });
  return r.body.items.find((i: { codigo: string }) => i.codigo === codigo);
};

describe.each(definiciones().map((d) => [d.tipo, d] as const))("tabla %s", (tipo, def) => {
  it("la definición calza con las columnas reales y sus largos", async () => {
    const r = await client.query(
      `SELECT column_name, data_type, character_maximum_length AS largo
         FROM information_schema.columns WHERE table_schema = 'pos' AND table_name = $1`,
      [def.tabla.replace("pos.", "")]
    );
    const columnas = new Map(r.rows.map((c) => [c.column_name, c]));
    // El mantenedor cubre todas las columnas de la tabla.
    const padre = def.jerarquia ? [def.jerarquia.columnaPadre] : [];
    expect([...columnas.keys()].sort()).toEqual(
      [def.columnaCodigo, ...def.campos.map((c) => c.nombre), ...padre].sort()
    );
    if (def.jerarquia) expect(columnas.get(def.jerarquia.columnaPadre).largo).toBe(def.largoCodigo);
    expect(columnas.get(def.columnaCodigo).largo).toBe(def.largoCodigo);
    for (const campo of def.campos) {
      if (campo.entero) expect(columnas.get(campo.nombre).data_type).toBe("integer");
      else expect(columnas.get(campo.nombre).largo).toBe(campo.largo);
    }
  });

  it("las columnas declaradas como uso existen", async () => {
    for (const uso of def.usos ?? []) {
      const r = await client.query(
        `SELECT 1 FROM information_schema.columns
          WHERE table_schema || '.' || table_name = $1 AND column_name = $2`,
        [uso.tabla, uso.columna]
      );
      expect(r.rowCount).toBe(1);
    }
  });

  it("consulta, crea, rechaza el duplicado, edita y elimina", async () => {
    expect((await request(app).get(`/tablas/${tipo}`)).status).toBe(200);

    // Un hijo necesita primero su padre.
    let padre: string | undefined;
    if (def.jerarquia?.esHijo) {
      padre = await codigoLibre(def);
      const r = await request(app)
        .post(`/tablas/${def.jerarquia.tipoPadre}`)
        .send({ codigo: padre, valores: valoresDePrueba(def, "PADRE") });
      expect(r.status).toBe(201);
    }

    const codigo = await codigoLibre(def);
    const alta = { codigo, valores: valoresDePrueba(def, "ALTA"), ...(padre && { padre }) };
    const creado = await request(app).post(`/tablas/${tipo}`).send(alta);
    expect(creado.body).toEqual(alta);
    expect(creado.status).toBe(201);
    expect(await buscar(def, codigo, padre)).toEqual(alta);

    expect((await request(app).post(`/tablas/${tipo}`).send(alta)).status).toBe(409);

    const cambio = { ...alta, valores: valoresDePrueba(def, "CAMBIO") };
    expect((await request(app).put(`/tablas/${tipo}`).send(cambio)).status).toBe(200);
    expect(await buscar(def, codigo, padre)).toEqual(cambio);

    const eliminar = () => request(app).delete(`/tablas/${tipo}`).query({ codigo, ...(padre && { padre }) });
    const eliminado = await eliminar();
    expect(eliminado.body).toEqual(cambio);
    expect(eliminado.status).toBe(200);
    expect(await buscar(def, codigo, padre)).toBeUndefined();
    expect((await eliminar()).status).toBe(404);
  });

  it("rechaza un código más largo que la columna", async () => {
    const r = await request(app)
      .post(`/tablas/${tipo}`)
      .send({ codigo: "Z".repeat(def.largoCodigo + 1), valores: valoresDePrueba(def, "X") });
    expect(r.status).toBe(400);
  });
});

describe("eliminar", () => {
  const moneda = () => definiciones().find((d) => d.tipo === "moneda") as TablaDefinicion;

  it("no elimina una moneda que usa un proveedor", async () => {
    const codigo = await codigoLibre(moneda());
    await request(app).post("/tablas/moneda").send({ codigo, valores: { nombre: "PRUEBA" } });
    // Dentro de la transacción: un proveedor pasa a usar la moneda de prueba.
    await client.query(
      `UPDATE pos.proveedor SET codmoneda = $1
        WHERE proveedor_id = (SELECT min(proveedor_id) FROM pos.proveedor)`,
      [codigo]
    );

    const r = await request(app).delete("/tablas/moneda").query({ codigo });
    expect(r.status).toBe(409);
    expect(r.body.message).toBe(`No se puede eliminar ${codigo} (PRUEBA): está en uso. Proveedores: 1`);
    expect(await buscar(moneda(), codigo)).toBeDefined();
  });

  it.each([[{}], [{ codigo: "" }], [{ codigo: "%" }]])("responde 404 sin un código existente (%j)", async (query) => {
    const antes = await client.query("SELECT count(*) FROM pos.tipoitems");
    expect((await request(app).delete("/tablas/tipoitems").query(query)).status).toBe(404);
    expect((await client.query("SELECT count(*) FROM pos.tipoitems")).rows).toEqual(antes.rows);
  });

  it("informa que está en uso si la base lo impide por una llave foránea", async () => {
    const real = new PostgresTablaMaestraRepository(client);
    real.delete = async () => {
      throw Object.assign(new Error("foreign key"), { code: "23503" });
    };
    const conLlave = express();
    conLlave.use(crearTablaMaestraRouter(real));
    const codigo = await codigoLibre(moneda());
    await request(app).post("/tablas/moneda").send({ codigo, valores: { nombre: "PRUEBA" } });

    const r = await request(conLlave).delete("/tablas/moneda").query({ codigo });
    expect(r.status).toBe(409);
    expect(r.body.message).toBe(`No se puede eliminar ${codigo} (PRUEBA): está en uso`);
  });
});

describe("campos opcionales y numéricos", () => {
  const def = () => definiciones().find((d) => d.tipo === "nivel_rotacion") as TablaDefinicion;
  const crear = (codigo: string, valores: Record<string, string>) =>
    request(app).post("/tablas/nivel_rotacion").send({ codigo, valores });

  it("graba NULL en la descripción opcional vacía y acepta 0 días", async () => {
    const codigo = await codigoLibre(def());
    const r = await crear(codigo, { dias_stock_minimo: "0", descripcion: "  " });
    expect(r.status).toBe(201);
    const fila = await client.query("SELECT * FROM pos.nivel_rotacion WHERE nivelr_id = $1", [codigo]);
    expect(fila.rows[0]).toEqual({ nivelr_id: codigo, descripcion: null, dias_stock_minimo: 0 });
    expect(await buscar(def(), codigo)).toEqual({ codigo, valores: { dias_stock_minimo: "0", descripcion: "" } });
  });

  it("quita los ceros a la izquierda de un entero", async () => {
    const r = await crear(await codigoLibre(def()), { dias_stock_minimo: "007" });
    expect(r.body.valores.dias_stock_minimo).toBe("7");
  });

  it.each([
    ["", "Días Stock Mínimo es obligatorio"],
    ["-1", "Días Stock Mínimo debe ser un número entero (0 o mayor)"],
    ["1.5", "Días Stock Mínimo debe ser un número entero (0 o mayor)"],
    ["abc", "Días Stock Mínimo debe ser un número entero (0 o mayor)"],
    ["1000000000", "Días Stock Mínimo admite hasta 9 dígitos (tiene 10)"],
  ])("rechaza los días %j", async (dias, mensaje) => {
    const r = await crear(await codigoLibre(def()), { dias_stock_minimo: dias });
    expect(r.status).toBe(400);
    expect(r.body.message).toBe(mensaje);
  });

  it("permite una moneda sin abreviatura", async () => {
    const moneda = definiciones().find((d) => d.tipo === "moneda") as TablaDefinicion;
    const codigo = await codigoLibre(moneda);
    const r = await request(app).post("/tablas/moneda").send({ codigo, valores: { nombre: "PRUEBA" } });
    expect(r.status).toBe(201);
    expect(r.body.valores).toEqual({ nombre: "PRUEBA", abreviatura: "" });
  });
});
