import { Pool, PoolClient } from "pg";

/** Fuera del alcance de la secuencia: se inserta sin consumir item_id. */
export const ID = 2000000000;

/**
 * Cliente para probar el alta: asigna item_id a mano desde `desde`, porque los
 * números que entrega una secuencia no vuelven con el ROLLBACK.
 */
export function sinSecuencia(client: PoolClient, desde: number): Pick<Pool, "query"> {
  let siguiente = desde;
  const query = (consulta: { text: string; values: unknown[] }) => {
    // Líneas de descripción extendida: el id sale de la numeración de línea.
    if (consulta.text.includes("INSERT INTO pos.item_desc_larga (item_id,")) {
      const text = consulta.text
        .replace("INSERT INTO pos.item_desc_larga (item_id,", "INSERT INTO pos.item_desc_larga (item_desc_larga_id, item_id,")
        .replace("SELECT $1, t.n", "OVERRIDING SYSTEM VALUE SELECT 2000000000 + t.n, $1, t.n");
      return client.query({ text, values: consulta.values });
    }
    if (!consulta.text.startsWith("INSERT INTO pos.item (")) return client.query(consulta);
    const values = [...consulta.values, siguiente++];
    const text = consulta.text
      .replace("INSERT INTO pos.item (", "INSERT INTO pos.item (item_id, ")
      .replace("VALUES (", `OVERRIDING SYSTEM VALUE VALUES ($${values.length}, `);
    return client.query({ text, values });
  };
  return { query: query as unknown as Pool["query"] };
}

/**
 * Inserta un ítem de prueba dentro de la transacción del caso (que se deshace).
 * Usa códigos con `~`, que no existen en los datos reales.
 */
export async function insertarItem(
  client: PoolClient,
  proveedorId: number,
  id: number,
  cambios: Record<string, unknown> = {}
) {
  const fila: Record<string, unknown> = {
    item_id: id,
    coditem1: "Z9Z",
    coditem2: 7,
    descripcion: "PIEZA DE PRUEBA 100%",
    codempresa: "ZZPRUEBA-1",
    fabricante: "FAB",
    proveedor_id: proveedorId,
    coduniversal: "VIEJO",
    codigouniversal: "1647868480",
    codigofabrica: "D695   264",
    unidadmedida: "",
    codigomonea: "",
    cuentacontable: 0,
    preciovta2: 0,
    indseriado: "0",
    indexistencia: "1",
    tipoitem: "~",
    cantidadmovbodega: 0,
    totalmoveliminados: 0,
    fechaultimomov: "1900-01-01",
    codestado: "V",
    indweb: "S",
    lealtadcomercial: "N",
    afectoiva: "S",
    indprocedencia: "S",
    nivelrotacion: "M",
    origen: "~~",
    codigoaplicacion: " ~1",
    codfamila: "",
    codsubfamilia: "",
    grupo: "DS",
    stockminimo: 2,
    stockmaximo: 9.5,
    preciocosto: 16092,
    peso: 1.25,
    altura: 2,
    largo: 3,
    ancho: 4,
    tiemporeposicion: 15,
    fechacreacion: "2006-12-12",
    fechacosto: "1900-01-01 04:42:45",
    ...cambios,
  };
  const columnas = Object.keys(fila);
  await client.query(
    `INSERT INTO pos.item (${columnas.join(", ")}) OVERRIDING SYSTEM VALUE
     VALUES (${columnas.map((_, i) => `$${i + 1}`).join(", ")})`,
    Object.values(fila)
  );
}
