import { ItemInvalidoError } from "./ItemModificacion";

/*
 * Descripción extendida (SAAD238): texto libre en líneas, en pos.item_desc_larga.
 */

/** Largo de pos.item_desc_larga.descripcion. */
export const LARGO_LINEA = 100;
const MAXIMO_POR_DEFECTO = 20;

/** Máximo de líneas por ítem. Es paramétrico: ITEM_DESC_EXT_MAX_LINEAS (20 si no está). */
export function maxLineas(): number {
  const valor = Number(process.env.ITEM_DESC_EXT_MAX_LINEAS);
  return Number.isInteger(valor) && valor > 0 ? valor : MAXIMO_POR_DEFECTO;
}

export interface DescExtendida {
  lineas: string[];
  maxLineas: number;
}

/** Lo que se grabará: sin espacios al final de cada línea ni líneas vacías al final. */
export function normalizarLineas(entrada: unknown): string[] {
  if (!Array.isArray(entrada) || entrada.some((l) => typeof l !== "string")) {
    throw new ItemInvalidoError("Las líneas deben ser una lista de textos");
  }
  const lineas = (entrada as string[]).map((l) => l.trimEnd());
  lineas.forEach((l, i) => {
    // eslint-disable-next-line no-control-regex
    if (/[\u0000-\u001f]/.test(l)) throw new ItemInvalidoError(`La línea ${i + 1} no puede tener saltos de línea`);
    if (l.length > LARGO_LINEA) {
      throw new ItemInvalidoError(`La línea ${i + 1} supera los ${LARGO_LINEA} caracteres`);
    }
  });
  while (lineas.length && lineas[lineas.length - 1] === "") lineas.pop();
  if (lineas.length > maxLineas()) {
    throw new ItemInvalidoError(`La descripción extendida admite hasta ${maxLineas()} líneas`);
  }
  return lineas;
}
