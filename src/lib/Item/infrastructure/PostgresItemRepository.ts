import { Pool } from "pg";
import {
  CodigoDesc,
  conSignificado,
  ESTADOS,
  ItemDetalle,
  ItemSearchResult,
  PROCEDENCIAS,
  ROTACIONES,
  SERIADO,
  SI_NO,
} from "../domain/Item";
import { CodigoItem, COLUMNAS_SIN_PANTALLA, formatoCodigoItem } from "../domain/ItemAlta";
import { Cambios, CAMPOS, ItemDuplicadoError, Maestro, NombreCampo } from "../domain/ItemModificacion";
import { ItemRepository } from "../domain/ItemRepository";

const s = (v: unknown): string => (v === null || v === undefined ? "" : String(v).trim());
const n = (v: unknown): number | null => (v === null || v === undefined ? null : Number(v));
const par = (codigo: unknown, descripcion: unknown): CodigoDesc => ({ codigo: s(codigo), descripcion: s(descripcion) });
const codigoItem2 = (v: unknown): string => s(v).padStart(3, "0");

/** Tabla y columna donde debe existir cada código elegible. */
const MAESTROS: Record<Maestro, { tabla: string; id: string; filtro?: "raiz" | "hijo" }> = {
  origen: { tabla: "origen", id: "origen_id" },
  aplicacion: { tabla: "aplicacion", id: "aplicacion_id" },
  tipoItem: { tabla: "tipoitems", id: "tipoitems_id" },
  familia: { tabla: "familia", id: "familia_id", filtro: "raiz" },
  subfamilia: { tabla: "familia", id: "familia_id", filtro: "hijo" },
};

/** `016-334` busca ese ítem; `016-` todos los de ese primer código. */
const CODIGO_ITEM = /^([A-Za-z0-9]{1,3})\s*-\s*(\d{0,3})$/;

/** 01/01/1900 es la marca de "sin fecha" de los datos migrados. */
const fecha = (columna: string): string =>
  `CASE WHEN ${columna}::date = DATE '1900-01-01' THEN '' ELSE to_char(${columna}, 'DD/MM/YYYY') END`;

/** Descripción de un código en su tabla; los datos migrados traen espacios sobrantes. */
const descripcionDe = (tabla: string, id: string, columna: string, extra = ""): string =>
  `(SELECT max(t.descripcion) FROM pos.${tabla} t
     WHERE upper(btrim(t.${id})) = upper(btrim(${columna}))${extra})`;

export class PostgresItemRepository implements ItemRepository {
  constructor(private client: Pick<Pool, "query">) {}

  async search(q: string, page: number, pageSize: number): Promise<ItemSearchResult> {
    const values: unknown[] = [];
    const param = (v: unknown) => `$${values.push(v)}`;
    let where = "TRUE";
    const orden: string[] = [];

    if (q) {
      const literal = q.replace(/[\\%_]/g, "\\$&");
      const contiene = param(`%${literal}%`);
      const conds = [`i.codempresa ILIKE ${contiene}`, `i.descripcion ILIKE ${contiene}`];
      const rangos: string[] = [];

      const codigo = CODIGO_ITEM.exec(q);
      if (codigo) {
        let porCodigo = `upper(btrim(i.coditem1)) = upper(${param(codigo[1])})`;
        if (codigo[2]) porCodigo += ` AND i.coditem2 = ${param(Number(codigo[2]))}::int`;
        conds.push(`(${porCodigo})`);
        rangos.push(`WHEN ${porCodigo} THEN 0`);
      }
      where = conds.join(" OR ");
      // El total se cuenta sólo con los parámetros del filtro: van antes que los del orden.
      const filtro = values.length;
      rangos.push(
        `WHEN upper(btrim(i.codempresa)) = upper(${param(q)}) THEN 1`,
        `WHEN i.codempresa ILIKE ${param(`${literal}%`)} THEN 2`
      );
      orden.push(`CASE ${rangos.join(" ")} ELSE 3 END`, "i.codempresa");
      return this.pagina(where, orden, values, filtro, page, pageSize);
    }

    orden.push("i.coditem1", "i.coditem2");
    return this.pagina(where, orden, values, 0, page, pageSize);
  }

  private async pagina(
    where: string,
    orden: string[],
    values: unknown[],
    parametrosDelFiltro: number,
    page: number,
    pageSize: number
  ): Promise<ItemSearchResult> {
    const todos = [...values, pageSize, (page - 1) * pageSize];
    const result = await this.client.query({
      text: `
        SELECT i.item_id, i.coditem1, i.coditem2, i.codempresa, i.descripcion, i.codestado,
               p.codproveedor, count(*) OVER() AS total
        FROM pos.item i
        LEFT JOIN pos.proveedor p ON p.proveedor_id = i.proveedor_id
        WHERE ${where}
        ORDER BY ${[...orden, "i.item_id"].join(", ")}
        LIMIT $${todos.length - 1} OFFSET $${todos.length}`,
      values: todos,
    });

    // Página fuera de rango => count(*) OVER() no devuelve filas; se recalcula.
    let total = result.rows.length ? Number(result.rows[0].total) : 0;
    if (!result.rows.length && page > 1) {
      const c = await this.client.query({
        text: `SELECT count(*) AS total FROM pos.item i WHERE ${where}`,
        values: values.slice(0, parametrosDelFiltro),
      });
      total = Number(c.rows[0].total);
    }

    return {
      items: result.rows.map((r) => ({
        id: Number(r.item_id),
        codigoItem: `${s(r.coditem1)}-${codigoItem2(r.coditem2)}`,
        codEmpresa: s(r.codempresa),
        descripcion: s(r.descripcion),
        proveedor: s(r.codproveedor),
        estado: conSignificado(s(r.codestado), ESTADOS),
      })),
      total,
      page,
      pageSize,
    };
  }

  async getById(id: number): Promise<ItemDetalle | null> {
    const result = await this.client.query({
      text: `
        SELECT i.item_id, i.coditem1, i.coditem2, i.descripcion, i.codestado, i.indweb, i.codempresa,
               i.codigouniversal, i.codigofabrica, i.proveedor_id, p.codproveedor, p.razonsocial,
               i.origen, ${descripcionDe("origen", "origen_id", "i.origen")} AS origen_desc,
               i.codigoaplicacion,
               ${descripcionDe("aplicacion", "aplicacion_id", "i.codigoaplicacion")} AS aplicacion_desc,
               i.peso, i.altura, i.largo, i.ancho,
               i.tipoitem, ${descripcionDe("tipoitems", "tipoitems_id", "i.tipoitem")} AS tipoitem_desc,
               i.nivelrotacion,
               ${descripcionDe("nivel_rotacion", "nivelr_id", "i.nivelrotacion")} AS rotacion_desc,
               i.codfamila,
               ${descripcionDe("familia", "familia_id", "i.codfamila", " AND t.familia_padre_id IS NULL")} AS familia_desc,
               i.codsubfamilia,
               ${descripcionDe(
                 "familia",
                 "familia_id",
                 "i.codsubfamilia",
                 " AND upper(btrim(t.familia_padre_id)) = upper(btrim(i.codfamila))"
               )} AS subfamilia_desc,
               i.indprocedencia, i.stockminimo, i.stockmaximo, i.preciocosto,
               ${fecha("i.fechacreacion")} AS fecha_incorporacion,
               ${fecha("i.fechacosto")} AS fecha_costo,
               i.indexistencia, i.indseriado, i.tiemporeposicion, i.lealtadcomercial, i.afectoiva,
               (SELECT count(*) FROM pos.item_desc_larga d WHERE d.item_id = i.item_id) AS lineas_desc
        FROM pos.item i
        LEFT JOIN pos.proveedor p ON p.proveedor_id = i.proveedor_id
        WHERE i.item_id = $1`,
      values: [id],
    });
    const r = result.rows[0];
    if (!r) return null;

    const rotacion = conSignificado(s(r.nivelrotacion), ROTACIONES);
    return {
      id: Number(r.item_id),
      codItem1: s(r.coditem1),
      codItem2: codigoItem2(r.coditem2),
      fechaIncorporacion: s(r.fecha_incorporacion),
      descripcion: s(r.descripcion),
      estado: conSignificado(s(r.codestado), ESTADOS),
      itemWeb: conSignificado(s(r.indweb), SI_NO),
      codEmpresa: s(r.codempresa),
      codUniversal: s(r.codigouniversal),
      proveedor: par(r.codproveedor, r.razonsocial),
      proveedorId: Number(r.proveedor_id),
      codProveedor: s(r.codigofabrica),
      origen: par(r.origen, r.origen_desc),
      aplicacion: par(r.codigoaplicacion, r.aplicacion_desc),
      peso: n(r.peso),
      alto: n(r.altura),
      largo: n(r.largo),
      ancho: n(r.ancho),
      tipoItem: par(r.tipoitem, r.tipoitem_desc),
      // La tabla de niveles manda; mientras no tenga el código, vale A/M/B.
      rotLogistica: { ...rotacion, descripcion: s(r.rotacion_desc) || rotacion.descripcion },
      familia: par(r.codfamila, r.familia_desc),
      subfamilia: par(r.codsubfamilia, r.subfamilia_desc),
      procedencia: conSignificado(s(r.indprocedencia), PROCEDENCIAS),
      stockMinimo: n(r.stockminimo),
      stockMaximo: n(r.stockmaximo),
      fechaCosto: s(r.fecha_costo),
      costoPromedio: n(r.preciocosto),
      // Sin significado confirmado para 0/1: se muestra el valor grabado.
      controlaSaldos: par(r.indexistencia, ""),
      seriado: conSignificado(s(r.indseriado), SERIADO),
      diasReposicion: n(r.tiemporeposicion),
      lealtadComercial: conSignificado(s(r.lealtadcomercial), SI_NO),
      gravadoIva: conSignificado(s(r.afectoiva), SI_NO),
      lineasDescExtendida: Number(r.lineas_desc),
    };
  }

  async lineasDescExtendida(id: number): Promise<string[] | null> {
    const r = await this.client.query({
      text: `SELECT d.descripcion FROM pos.item i
             LEFT JOIN pos.item_desc_larga d ON d.item_id = i.item_id
             WHERE i.item_id = $1 ORDER BY d.nro_linea`,
      values: [id],
    });
    if (!r.rows.length) return null;
    return r.rows.filter((f) => f.descripcion !== null).map((f) => s(f.descripcion));
  }

  async guardarDescExtendida(id: number, lineas: string[], usuario: string): Promise<boolean> {
    const existe = await this.client.query({
      text: `UPDATE pos.item SET usuarioultmmodificacion = $2, fechaultmmodificacion = now()
             WHERE item_id = $1 RETURNING 1`,
      values: [id, usuario],
    });
    if (!existe.rows.length) return false;
    // Una sola sentencia (atómica): se reescriben las líneas 1..n y se borran las que sobran.
    await this.client.query({
      text: `WITH nuevas AS (
               INSERT INTO pos.item_desc_larga (item_id, nro_linea, descripcion)
               SELECT $1, t.n, t.d FROM unnest($2::text[]) WITH ORDINALITY AS t(d, n)
               ON CONFLICT (item_id, nro_linea) DO UPDATE SET descripcion = EXCLUDED.descripcion
             )
             DELETE FROM pos.item_desc_larga WHERE item_id = $1 AND nro_linea > $3`,
      values: [id, lineas, lineas.length],
    });
    return true;
  }

  async create(codigo: CodigoItem, valores: Cambios, usuario: string): Promise<number> {
    const fila: Record<string, unknown> = {
      ...COLUMNAS_SIN_PANTALLA,
      coditem1: codigo.codItem1,
      coditem2: codigo.codItem2,
      usuarioultmmodificacion: usuario,
    };
    for (const campo of Object.keys(valores) as NombreCampo[]) fila[CAMPOS[campo].columna] = valores[campo];
    const columnas = Object.keys(fila);
    const proveedor = `$${columnas.indexOf("proveedor_id") + 1}`;
    try {
      const r = await this.client.query({
        // item_id lo asigna la secuencia; las fechas, la base.
        // fabricante guarda el código del proveedor, con el ancho de la columna (10).
        text: `INSERT INTO pos.item (${columnas.join(", ")}, fabricante, fechacreacion, fechaultmmodificacion)
               VALUES (${columnas.map((_, i) => `$${i + 1}`).join(", ")},
                 (SELECT rpad(btrim(codproveedor), 10) FROM pos.proveedor WHERE proveedor_id = ${proveedor}),
                 CURRENT_DATE, now())
               RETURNING item_id`,
        values: Object.values(fila),
      });
      return Number(r.rows[0].item_id);
    } catch (error) {
      // Otro usuario grabó el mismo código entre la revisión y el alta.
      if ((error as { constraint?: string }).constraint === "idx_unique_coditems") {
        throw new ItemDuplicadoError(`El ítem ${formatoCodigoItem(codigo)} ya existe`);
      }
      throw error;
    }
  }

  async existeCodigoItem({ codItem1, codItem2 }: CodigoItem): Promise<boolean> {
    const r = await this.client.query({
      text: "SELECT 1 FROM pos.item WHERE upper(btrim(coditem1)) = upper($1) AND coditem2 = $2",
      values: [codItem1, codItem2],
    });
    return r.rows.length > 0;
  }

  async update(id: number, cambios: Cambios, usuario: string): Promise<boolean> {
    const values: unknown[] = [id, usuario];
    const asignaciones = (Object.keys(cambios) as NombreCampo[]).map(
      (campo) => `${CAMPOS[campo].columna} = $${values.push(cambios[campo])}`
    );
    const r = await this.client.query({
      text: `UPDATE pos.item
             SET ${[...asignaciones, "usuarioultmmodificacion = $2", "fechaultmmodificacion = now()"].join(", ")}
             WHERE item_id = $1`,
      values,
    });
    return (r.rowCount ?? 0) > 0;
  }

  async existeProveedor(proveedorId: number): Promise<boolean> {
    const r = await this.client.query({
      text: "SELECT 1 FROM pos.proveedor WHERE proveedor_id = $1",
      values: [proveedorId],
    });
    return r.rows.length > 0;
  }

  async buscarCodigo(maestro: Maestro, codigo: string, padre?: string): Promise<string | null> {
    const { tabla, id, filtro } = MAESTROS[maestro];
    const values: unknown[] = [codigo];
    let where = `upper(btrim(${id})) = upper($1)`;
    if (filtro === "raiz") where += " AND familia_padre_id IS NULL";
    if (filtro === "hijo") where += ` AND upper(btrim(familia_padre_id)) = upper($${values.push(padre ?? "")})`;
    const r = await this.client.query({
      text: `SELECT btrim(${id}) AS codigo FROM pos.${tabla} WHERE ${where} LIMIT 1`,
      values,
    });
    return r.rows[0]?.codigo ?? null;
  }

  itemConCodEmpresa(codEmpresa: string, excluirId: number): Promise<string | null> {
    return this.otroItem("upper(btrim(codempresa)) = upper($2)", [excluirId, codEmpresa]);
  }

  itemConCodProveedor(codigo: string, proveedorId: number, excluirId: number): Promise<string | null> {
    return this.otroItem("upper(btrim(codigofabrica)) = upper($2) AND proveedor_id = $3", [
      excluirId,
      codigo,
      proveedorId,
    ]);
  }

  private async otroItem(where: string, values: unknown[]): Promise<string | null> {
    const r = await this.client.query({
      text: `SELECT coditem1, coditem2 FROM pos.item
             WHERE item_id <> $1 AND ${where}
             ORDER BY coditem1, coditem2 LIMIT 1`,
      values,
    });
    const row = r.rows[0];
    return row ? `${s(row.coditem1)}-${codigoItem2(row.coditem2)}` : null;
  }
}
