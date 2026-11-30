import { Registro, RegistroEnUsoError, RegistroNoEncontradoError, TablaMaestraRepository } from "../domain/TablaMaestraRepository";
import { exigirDefinicion, RegistroEntrada, texto } from "./TablaMaestraEntrada";

/**
 * Eliminación: borrado físico, sólo si el registro no está en uso (un padre con
 * hijos lo está). La confirmación la pide la pantalla.
 */
export class TablaMaestraDelete {
  constructor(private readonly repository: TablaMaestraRepository) {}

  async run(tipo: string, entrada: RegistroEntrada): Promise<Registro> {
    const def = exigirDefinicion(tipo);
    const codigo = texto(entrada.codigo);
    const actual = codigo ? await this.repository.getByCodigo(def, codigo, texto(entrada.padre)) : null;
    if (!actual) throw new RegistroNoEncontradoError(`El código ${codigo || "(vacío)"} no existe`);

    const nombre = def.campos
      .filter((c) => !c.entero)
      .map((c) => actual.valores[c.nombre])
      .find(Boolean);
    const rechazo = `No se puede eliminar ${actual.codigo} (${nombre || "sin descripción"}): está en uso`;

    const detalle: string[] = [];
    for (const uso of def.usos ?? []) {
      const total = await this.repository.contarUsos(uso, actual.codigo);
      if (total > 0) detalle.push(`${uso.nombre}: ${total}`);
    }
    if (detalle.length) throw new RegistroEnUsoError(`${rechazo}. ${detalle.join(", ")}`);

    try {
      await this.repository.delete(def, actual);
    } catch (error) {
      // La base lo impide por una llave foránea (p. ej. un hijo recién creado).
      if ((error as { code?: string }).code === "23503") throw new RegistroEnUsoError(rechazo);
      throw error;
    }
    return actual;
  }
}
