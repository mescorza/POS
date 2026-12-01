import { Pool } from "pg";
import {
  LocalidadCreateValues,
  LocalidadListItem,
  LocalidadRepository,
  LocalidadSearchResult,
} from "../domain/LocalidadRepository";

const s = (v: unknown): string => (v === null || v === undefined ? "" : String(v).trim());

const SELECT_LOCALIDAD = `
  SELECT c.localidad_id, c.nombre, c.comuna_id, r.nombre AS comuna, p.nombre AS ciudad, c.saad_codigo,
         c.saad_descripcion,
         (SELECT count(*) FROM pos.proveedor x WHERE btrim(x.localidad_id) = c.localidad_id::text) AS proveedores`;

const toItem = (r: any): LocalidadListItem => ({
  id: Number(r.localidad_id),
  nombre: s(r.nombre),
  comunaId: Number(r.comuna_id),
  comuna: s(r.comuna),
  ciudad: s(r.ciudad),
  saad: s(r.saad_codigo),
  saadDescripcion: s(r.saad_descripcion),
  proveedores: Number(r.proveedores),
});

/** Consulta sobre pos.localidad (esquema `pos`). */
export class PostgresLocalidadRepository implements LocalidadRepository {
  private client: Pool;

  constructor(databaseUrl: string) {
    this.client = new Pool({ connectionString: databaseUrl });
  }

  async getById(id: number): Promise<LocalidadListItem | null> {
    const r = await this.client.query(
      `${SELECT_LOCALIDAD}
       FROM pos.localidad c
       LEFT JOIN pos.comuna r ON r.comuna_id = c.comuna_id
       LEFT JOIN pos.ciudad p ON p.ciudad_id = r.ciudad_id
       WHERE c.localidad_id = $1`,
      [id]
    );
    return r.rows.length ? toItem(r.rows[0]) : null;
  }

  async buscarPorNombreEnComuna(nombre: string, comunaId: number, excluirId?: number): Promise<LocalidadListItem | null> {
    const r = await this.client.query(
      `${SELECT_LOCALIDAD}
       FROM pos.localidad c
       LEFT JOIN pos.comuna r ON r.comuna_id = c.comuna_id
       LEFT JOIN pos.ciudad p ON p.ciudad_id = r.ciudad_id
       WHERE c.comuna_id = $2 AND lower(btrim(c.nombre)) = lower(btrim($1))
         AND ($3::int IS NULL OR c.localidad_id <> $3)
       ORDER BY c.localidad_id LIMIT 1`,
      [nombre, comunaId, excluirId ?? null]
    );
    return r.rows.length ? toItem(r.rows[0]) : null;
  }

  /** Sólo las 4 columnas editables; localidad_id y externalid no se tocan. */
  async update(id: number, v: LocalidadCreateValues): Promise<void> {
    await this.client.query(
      `UPDATE pos.localidad
          SET nombre = $2, comuna_id = $3, saad_codigo = $4, saad_descripcion = $5
        WHERE localidad_id = $1`,
      [id, v.nombre, v.comunaId, v.saad, v.saadDescripcion]
    );
  }

  async comunaExiste(comunaId: number): Promise<boolean> {
    const r = await this.client.query("SELECT 1 FROM pos.comuna WHERE comuna_id = $1 LIMIT 1", [comunaId]);
    return r.rows.length > 0;
  }

  /** El código (localidad_id) lo digita el usuario: se inserta tal cual. externalid queda NULL. */
  async create(id: number, v: LocalidadCreateValues): Promise<number> {
    const r = await this.client.query(
      `INSERT INTO pos.localidad (localidad_id, nombre, comuna_id, saad_codigo, saad_descripcion, externalid)
       VALUES ($1, $2, $3, $4, $5, NULL)
       RETURNING localidad_id`,
      [id, v.nombre, v.comunaId, v.saad, v.saadDescripcion]
    );
    return Number(r.rows[0].localidad_id);
  }

  async search(q: string, page: number, pageSize: number): Promise<LocalidadSearchResult> {
    const values: unknown[] = [];
    let where = "TRUE";

    if (q) {
      values.push(`%${q}%`);
      where = `(c.nombre ILIKE $1 OR c.localidad_id::text LIKE $1 OR c.saad_codigo ILIKE $1
                OR c.saad_descripcion ILIKE $1 OR r.nombre ILIKE $1 OR p.nombre ILIKE $1)`;
    }
    values.push(pageSize, (page - 1) * pageSize);
    const limitIdx = values.length - 1;
    const offsetIdx = values.length;

    const result = await this.client.query({
      text: `
        SELECT c.localidad_id, c.nombre, c.comuna_id, r.nombre AS comuna, p.nombre AS ciudad, c.saad_codigo, c.saad_descripcion,
               (SELECT count(*) FROM pos.proveedor x WHERE btrim(x.localidad_id) = c.localidad_id::text) AS proveedores,
               count(*) OVER() AS total
        FROM pos.localidad c
        LEFT JOIN pos.comuna r ON r.comuna_id = c.comuna_id
        LEFT JOIN pos.ciudad p ON p.ciudad_id = r.ciudad_id
        WHERE ${where}
        ORDER BY p.nombre NULLS LAST, r.nombre NULLS LAST, c.comuna_id, c.nombre, c.localidad_id
        LIMIT $${limitIdx} OFFSET $${offsetIdx}`,
      values,
    });

    return {
      items: result.rows.map((r) => ({
        id: Number(r.localidad_id),
        nombre: s(r.nombre),
        comunaId: Number(r.comuna_id),
        comuna: s(r.comuna),
        ciudad: s(r.ciudad),
        saad: s(r.saad_codigo),
        saadDescripcion: s(r.saad_descripcion),
        proveedores: Number(r.proveedores),
      })),
      total: result.rows.length ? Number(result.rows[0].total) : 0,
      page,
      pageSize,
    };
  }
}
