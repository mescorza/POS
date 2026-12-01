import { Pool } from "pg";
import { TablaDefinicion, Uso } from "../domain/TablaDefinicion";
import { Registro, RegistroPage, TablaMaestraRepository } from "../domain/TablaMaestraRepository";

const s = (v: unknown): string => (v === null || v === undefined ? "" : String(v).trim());

/** Un Pool en la aplicación; en las pruebas, un cliente dentro de una transacción. */
export type Consultable = Pick<Pool, "query">;

/**
 * Los nombres de tabla y columna vienen de la definición (lista cerrada del
 * dominio); todo lo que escribe el usuario viaja como parámetro.
 */
export class PostgresTablaMaestraRepository implements TablaMaestraRepository {
  constructor(private readonly db: Consultable) {}

  private columnas(def: TablaDefinicion): string {
    const padre = def.jerarquia ? [def.jerarquia.columnaPadre] : [];
    return [def.columnaCodigo, ...def.campos.map((c) => c.nombre), ...padre].join(", ");
  }

  private toRegistro(def: TablaDefinicion, row: Record<string, unknown>): Registro {
    const registro: Registro = {
      codigo: s(row[def.columnaCodigo]),
      valores: Object.fromEntries(def.campos.map((c) => [c.nombre, s(row[c.nombre])])),
    };
    const padre = def.jerarquia ? s(row[def.jerarquia.columnaPadre]) : "";
    if (padre) registro.padre = padre;
    return registro;
  }

  /** Condición que limita al nivel de la definición; agrega a `params` el padre si hace falta. */
  private nivel(def: TablaDefinicion, padre: string | undefined, params: unknown[]): string {
    if (!def.jerarquia) return "TRUE";
    if (!def.jerarquia.esHijo) return `${def.jerarquia.columnaPadre} IS NULL`;
    // Sin padre el parámetro va vacío y no coincide con ningún hijo.
    params.push(padre ?? "");
    return `btrim(${def.jerarquia.columnaPadre}) = $${params.length}`;
  }

  async search(def: TablaDefinicion, q: string, page: number, pageSize: number, padre?: string): Promise<RegistroPage> {
    const filtro: unknown[] = [];
    let where = this.nivel(def, padre, filtro);
    if (q) {
      // % y _ escritos por el usuario se buscan literalmente.
      filtro.push(`%${q.replace(/[\\%_]/g, "\\$&")}%`);
      const coincide = [def.columnaCodigo, ...def.campos.map((c) => c.nombre)]
        .map((col) => `${col}::text ILIKE $${filtro.length}`)
        .join(" OR ");
      where = `${where} AND (${coincide})`;
    }
    const total = await this.db.query(`SELECT count(*) AS total FROM ${def.tabla} WHERE ${where}`, filtro);
    const filas = await this.db.query(
      `SELECT ${this.columnas(def)} FROM ${def.tabla} WHERE ${where}
        ORDER BY ${def.columnaCodigo}
        LIMIT $${filtro.length + 1} OFFSET $${filtro.length + 2}`,
      [...filtro, pageSize, (page - 1) * pageSize]
    );
    return {
      items: filas.rows.map((r) => this.toRegistro(def, r)),
      total: Number(total.rows[0].total),
    };
  }

  private async buscar(def: TablaDefinicion, condicion: string, params: unknown[]): Promise<Registro | null> {
    const r = await this.db.query(
      `SELECT ${this.columnas(def)} FROM ${def.tabla} WHERE ${condicion} LIMIT 1`,
      params
    );
    return r.rows.length ? this.toRegistro(def, r.rows[0]) : null;
  }

  getByCodigo(def: TablaDefinicion, codigo: string, padre?: string): Promise<Registro | null> {
    const params: unknown[] = [codigo];
    const nivel = this.nivel(def, padre, params);
    return this.buscar(def, `btrim(${def.columnaCodigo}) = $1 AND ${nivel}`, params);
  }

  buscarPorCodigo(def: TablaDefinicion, codigo: string): Promise<Registro | null> {
    return this.buscar(def, `upper(btrim(${def.columnaCodigo})) = upper($1)`, [codigo]);
  }

  /** Valores en el orden de los campos; vacío = NULL. */
  private parametros(def: TablaDefinicion, registro: Registro): (string | null)[] {
    return def.campos.map((c) => registro.valores[c.nombre] || null);
  }

  async create(def: TablaDefinicion, registro: Registro): Promise<void> {
    const params = [registro.codigo, ...this.parametros(def, registro)];
    if (def.jerarquia) params.push(registro.padre ?? null);
    await this.db.query(
      `INSERT INTO ${def.tabla} (${this.columnas(def)}) VALUES (${params.map((_, i) => `$${i + 1}`).join(", ")})`,
      params
    );
  }

  async update(def: TablaDefinicion, registro: Registro): Promise<void> {
    const asignaciones = def.campos.map((c, i) => `${c.nombre} = $${i + 2}`).join(", ");
    const params: unknown[] = [registro.codigo, ...this.parametros(def, registro)];
    const nivel = this.nivel(def, registro.padre, params);
    await this.db.query(
      `UPDATE ${def.tabla} SET ${asignaciones} WHERE btrim(${def.columnaCodigo}) = $1 AND ${nivel}`,
      params
    );
  }

  async contarUsos(uso: Uso, codigo: string): Promise<number> {
    const r = await this.db.query(
      `SELECT count(*) AS total FROM ${uso.tabla} WHERE upper(btrim(${uso.columna}::text)) = upper($1)`,
      [codigo]
    );
    return Number(r.rows[0].total);
  }

  async delete(def: TablaDefinicion, registro: Registro): Promise<void> {
    const params: unknown[] = [registro.codigo];
    const nivel = this.nivel(def, registro.padre, params);
    await this.db.query(`DELETE FROM ${def.tabla} WHERE btrim(${def.columnaCodigo}) = $1 AND ${nivel}`, params);
  }
}
