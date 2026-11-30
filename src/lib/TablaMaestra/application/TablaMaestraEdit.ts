import { Registro, RegistroNoEncontradoError, TablaMaestraRepository } from "../domain/TablaMaestraRepository";
import { exigirDefinicion, normalizarValores, RegistroEntrada, texto } from "./TablaMaestraEntrada";

/** Edición: cambia los campos; el código identifica al registro y no se cambia, ni tampoco su padre. */
export class TablaMaestraEdit {
  constructor(private readonly repository: TablaMaestraRepository) {}

  async run(tipo: string, entrada: RegistroEntrada): Promise<Registro> {
    const def = exigirDefinicion(tipo);
    const codigo = texto(entrada.codigo);
    const actual = codigo ? await this.repository.getByCodigo(def, codigo, texto(entrada.padre)) : null;
    if (!actual) throw new RegistroNoEncontradoError(`El código ${codigo || "(vacío)"} no existe`);

    const registro: Registro = { ...actual, valores: normalizarValores(def, entrada.valores) };
    await this.repository.update(def, registro);
    return registro;
  }
}
