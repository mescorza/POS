import { TablaDefinicion } from "../domain/TablaDefinicion";
import { Registro, RegistroDuplicadoError, RegistroInvalidoError, TablaMaestraRepository } from "../domain/TablaMaestraRepository";
import { exigirDefinicion, normalizarValores, RegistroEntrada, texto } from "./TablaMaestraEntrada";

/**
 * Alta. El código lo digita el usuario: obligatorio, sin espacios, en
 * mayúsculas, con el largo de la columna y único (409 nombrando al que lo usa).
 * Un hijo exige además un padre existente.
 */
export class TablaMaestraCreate {
  constructor(private readonly repository: TablaMaestraRepository) {}

  async run(tipo: string, entrada: RegistroEntrada): Promise<Registro> {
    const def = exigirDefinicion(tipo);

    const codigo = texto(entrada.codigo).toUpperCase();
    if (!codigo) throw new RegistroInvalidoError("Código es obligatorio");
    if (/\s/.test(codigo)) throw new RegistroInvalidoError("Código no admite espacios");
    if (codigo.length > def.largoCodigo) {
      throw new RegistroInvalidoError(
        `Código admite hasta ${def.largoCodigo} caracter${def.largoCodigo === 1 ? "" : "es"} (tiene ${codigo.length})`
      );
    }
    const registro: Registro = { codigo, valores: normalizarValores(def, entrada.valores) };
    if (def.jerarquia?.esHijo) registro.padre = await this.exigirPadre(def, texto(entrada.padre));

    const existente = await this.repository.buscarPorCodigo(def, codigo);
    if (existente) {
      const nombre = def.campos
        .filter((c) => !c.entero)
        .map((c) => existente.valores[c.nombre])
        .find(Boolean);
      const descripcion = nombre || "sin descripción";
      const { jerarquia } = def;
      if (!jerarquia) {
        throw new RegistroDuplicadoError(`El código ${existente.codigo} ya existe (${descripcion})`);
      }
      // El código puede estar en el otro nivel: se dice dónde.
      const nivel = existente.padre ? `${jerarquia.nombreHijo} de ${existente.padre}` : jerarquia.nombrePadre;
      throw new RegistroDuplicadoError(`El código ${existente.codigo} ya existe: ${descripcion} (${nivel})`);
    }

    try {
      await this.repository.create(def, registro);
    } catch (error) {
      // Otro usuario grabó el mismo código entre la verificación y el insert (PK).
      if ((error as { code?: string }).code === "23505") {
        throw new RegistroDuplicadoError(`El código ${codigo} ya existe`);
      }
      throw error;
    }
    return registro;
  }

  /** El padre debe existir y ser de primer nivel. Devuelve su código tal como está grabado. */
  private async exigirPadre(def: TablaDefinicion, codigo: string): Promise<string> {
    const { tipoPadre, nombrePadre } = def.jerarquia!;
    if (!codigo) throw new RegistroInvalidoError(`Debe elegir ${nombrePadre}`);
    const padre = await this.repository.getByCodigo(exigirDefinicion(tipoPadre), codigo);
    if (!padre) throw new RegistroInvalidoError(`${nombrePadre} ${codigo} no existe`);
    return padre.codigo;
  }
}
