import { Pool } from "pg";
import {
  ComunaCreateValues,
  ComunaListItem,
  ComunaRepository,
  ComunaSearchResult,
} from "../domain/ComunaRepository";

const s = (v: unknown): string => (v === null || v === undefined ? "" : String(v).trim());

const SELECT_COMUNA = `
  SELECT m.comuna_id, m.nombre, m.ciudad_id, c.nombre AS ciudad, r.nombre AS region,
         m.saad_codigo, m.saad_descripcion,
         (SELECT count(*) FROM pos.localidad l WHERE l.comuna_id = m.comuna_id) AS localidades,
         (SELECT count(*) FROM pos.proveedor x WHERE x.comuna_id = m.comuna_id) AS proveedores
  FROM pos.comuna m
  LEFT JOIN pos.ciudad c ON c.ciudad_id = m.ciudad_id
  LEFT JOIN pos.region r ON r.region_id = c.region_id`;

const toItem = (r: any): ComunaListItem => ({
  id: Number(r.comuna_id),
  nombre: s(r.nombre),
  ciudadId: Number(r.ciudad_id),
  ciudad: s(r.ciudad),
  region: s(r.region),
  saad: s(r.saad_codigo),
  saadDescripcion: s(r.saad_descripcion),
  localidades: Number(r.localidades),
  proveedores: Number(r.proveedores),
});

/** Consulta sobre pos.comuna (esquema `pos`). */
export class PostgresComunaRepository implements ComunaRepository {
  private client: Pool;

  constructor(databaseUrl: string) {
    this.client = new Pool({ connectionString: databaseUrl });
  }

  async getById(id: number): Promise<ComunaListItem | null> {
    const r = await this.client.query(`${SELECT_COMUNA} WHERE m.comuna_id = $1`, [id]);
    return r.rows.length ? toItem(r.rows[0]) : null;
  }

  async buscarPorNombreEnCiudad(nombre: string, ciudadId: number): Promise<ComunaListItem | null> {
    const r = await this.client.query(
      `${SELECT_COMUNA}
       WHERE m.ciudad_id = $2 AND lower(btrim(m.nombre)) = lower(btrim($1))
       ORDER BY m.comuna_id LIMIT 1`,
      [nombre, ciudadId]
    );
    return r.rows.length ? toItem(r.rows[0]) : null;
  }

  async ciudadExiste(ciudadId: number): Promise<boolean> {
    const r = await this.client.query("SELECT 1 FROM pos.ciudad WHERE ciudad_id = $1 LIMIT 1", [ciudadId]);
    return r.rows.length > 0;
  }

  /** El código (comuna_id) lo digita el usuario: se inserta tal cual. externalid queda NULL. */
  async create(id: number, v: ComunaCreateValues): Promise<number> {
    const r = await this.client.query(
      `INSERT INTO pos.comuna (comuna_id, nombre, ciudad_id, saad_codigo, saad_descripcion, externalid)
       VALUES ($1, $2, $3, $4, $5, NULL)
       RETURNING comuna_id`,
      [id, v.nombre, v.ciudadId, v.saad, v.saadDescripcion]
    );
    return Number(r.rows[0].comuna_id);
  }

  async search(q: string, page: number, pageSize: number): Promise<ComunaSearchResult> {
    const values: unknown[] = [];
    let where = "TRUE";

    if (q) {
      values.push(`%${q}%`);
      where = `(m.nombre ILIKE $1 OR m.comuna_id::text LIKE $1 OR m.saad_codigo ILIKE $1
                OR m.saad_descripcion ILIKE $1 OR c.nombre ILIKE $1 OR r.nombre ILIKE $1)`;
    }
    values.push(pageSize, (page - 1) * pageSize);
    const limitIdx = values.length - 1;
    const offsetIdx = values.length;

    const result = await this.client.query({
      text: `
        SELECT m.comuna_id, m.nombre, m.ciudad_id, c.nombre AS ciudad, r.nombre AS region,
               m.saad_codigo, m.saad_descripcion,
               (SELECT count(*) FROM pos.localidad l WHERE l.comuna_id = m.comuna_id) AS localidades,
               (SELECT count(*) FROM pos.proveedor x WHERE x.comuna_id = m.comuna_id) AS proveedores,
               count(*) OVER() AS total
        FROM pos.comuna m
        LEFT JOIN pos.ciudad c ON c.ciudad_id = m.ciudad_id
        LEFT JOIN pos.region r ON r.region_id = c.region_id
        WHERE ${where}
        ORDER BY r.nombre NULLS LAST, c.nombre NULLS LAST, m.ciudad_id, m.nombre, m.comuna_id
        LIMIT $${limitIdx} OFFSET $${offsetIdx}`,
      values,
    });

    return {
      items: result.rows.map((r) => ({
        id: Number(r.comuna_id),
        nombre: s(r.nombre),
        ciudadId: Number(r.ciudad_id),
        ciudad: s(r.ciudad),
        region: s(r.region),
        saad: s(r.saad_codigo),
        saadDescripcion: s(r.saad_descripcion),
        localidades: Number(r.localidades),
        proveedores: Number(r.proveedores),
      })),
      total: result.rows.length ? Number(result.rows[0].total) : 0,
      page,
      pageSize,
    };
  }
}
