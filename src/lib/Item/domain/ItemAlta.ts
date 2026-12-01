import { ItemInvalidoError } from "./ItemModificacion";

/** Código Ítem: lo digita el usuario en el alta y después no cambia. */
export interface CodigoItem {
  codItem1: string;
  codItem2: number;
}

export const formatoCodigoItem = ({ codItem1, codItem2 }: CodigoItem): string =>
  `${codItem1}-${String(codItem2).padStart(3, "0")}`;

const texto = (v: unknown): string => (typeof v === "string" || typeof v === "number" ? String(v).trim() : "");

export function normalizarCodigoItem(codItem1: unknown, codItem2: unknown): CodigoItem {
  const primero = texto(codItem1).toUpperCase();
  const segundo = texto(codItem2);
  if (!primero || !segundo) throw new ItemInvalidoError("El Código Ítem es obligatorio (sus dos partes)");
  if (!/^[A-Z0-9]{3}$/.test(primero)) {
    throw new ItemInvalidoError("La primera parte del Código Ítem debe tener 3 letras o números");
  }
  if (!/^\d{1,3}$/.test(segundo) || Number(segundo) === 0) {
    throw new ItemInvalidoError("La segunda parte del Código Ítem debe ser un número de 1 a 999");
  }
  return { codItem1: primero, codItem2: Number(segundo) };
}

/**
 * Columnas de pos.item que no están en las pantallas: se graban como en los
 * ítems sin movimientos ya existentes (blanco, cero, `00`, `999`, sin fecha).
 * Incluye `indexistencia` y `preciocosto`, que la ficha muestra en sólo lectura.
 * `fabricante` (el código del proveedor) lo pone el repositorio.
 */
export const COLUMNAS_SIN_PANTALLA: Readonly<Record<string, string | number>> = {
  coduniversal: "",
  unidadmedida: "",
  codigomonea: "00",
  grupo: "999",
  fechacosto: "1900-01-01",
  cuentacontable: 0,
  preciovta2: 0,
  cantidadmovbodega: 0,
  totalmoveliminados: 0,
  // 01/01/1900 es la marca de "sin fecha" de los datos migrados.
  fechaultimomov: "1900-01-01",
  indexistencia: "0",
  preciocosto: 0,
};
