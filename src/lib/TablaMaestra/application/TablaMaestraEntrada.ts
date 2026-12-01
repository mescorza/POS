import { definicionDe, TablaDefinicion } from "../domain/TablaDefinicion";
import { RegistroInvalidoError, RegistroNoEncontradoError } from "../domain/TablaMaestraRepository";

export interface RegistroEntrada {
  codigo?: unknown;
  valores?: unknown;
  padre?: unknown;
}

export function exigirDefinicion(tipo: string): TablaDefinicion {
  const def = definicionDe(tipo);
  if (!def) throw new RegistroNoEncontradoError(`No existe el mantenedor "${tipo}"`);
  return def;
}

export const texto = (v: unknown): string =>
  typeof v === "string" || typeof v === "number" ? String(v).trim() : "";

/**
 * Limpia y valida los campos: obligatorios, enteros y largo de la columna.
 * Un campo opcional vacío queda como "" (el repositorio lo graba como NULL).
 */
export function normalizarValores(def: TablaDefinicion, entrada: unknown): Record<string, string> {
  const origen = (entrada ?? {}) as Record<string, unknown>;
  const valores: Record<string, string> = {};
  for (const campo of def.campos) {
    let valor = texto(origen[campo.nombre]).replace(/\s+/g, " ");
    if (!valor) {
      if (campo.obligatorio) throw new RegistroInvalidoError(`${campo.etiqueta} es obligatorio`);
    } else if (campo.entero && !/^\d+$/.test(valor)) {
      throw new RegistroInvalidoError(`${campo.etiqueta} debe ser un número entero (0 o mayor)`);
    }
    if (valor.length > campo.largo) {
      const unidad = campo.entero ? "dígitos" : "caracteres";
      throw new RegistroInvalidoError(
        `${campo.etiqueta} admite hasta ${campo.largo} ${unidad} (tiene ${valor.length})`
      );
    }
    // "007" se guarda (y se muestra) como 7.
    if (campo.entero && valor) valor = String(Number(valor));
    valores[campo.nombre] = valor;
  }
  return valores;
}
