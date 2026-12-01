import { ItemDetalle } from "../domain/Item";
import { CodigoItem, formatoCodigoItem, normalizarCodigoItem } from "../domain/ItemAlta";
import { CAMPOS, ItemDuplicadoError, ItemInvalidoError, NombreCampo, normalizar } from "../domain/ItemModificacion";
import { ItemRepository } from "../domain/ItemRepository";
import { esCampo, usuarioValido, validarCodigos, validarDuplicados, validarStock, ValoresItem } from "./ItemReglas";

/** Valen cuando no se indican: sus columnas no admiten quedar en blanco o no tendrían sentido. */
const POR_DEFECTO: Partial<Record<NombreCampo, string>> = { estado: "V", seriado: "0" };

/** Da de alta un ítem con el Código Ítem y los datos que digitó el usuario. */
export class ItemCreate {
  constructor(private repository: ItemRepository) {}

  async run(entrada: unknown, usuario: unknown): Promise<ItemDetalle> {
    if (!entrada || typeof entrada !== "object" || Array.isArray(entrada)) {
      throw new ItemInvalidoError("No se indicaron los datos del ítem");
    }
    const quien = usuarioValido(usuario);
    const { codItem1, codItem2, ...resto } = entrada as Record<string, unknown>;
    const ajeno = Object.keys(resto).find((nombre) => !esCampo(nombre));
    if (ajeno !== undefined) throw new ItemInvalidoError(`El campo "${ajeno}" no se puede grabar`);

    const codigo: CodigoItem = normalizarCodigoItem(codItem1, codItem2);
    const valores = {} as ValoresItem;
    for (const nombre of Object.keys(CAMPOS) as NombreCampo[]) {
      const dado = resto[nombre];
      const vacio = dado === undefined || dado === null || dado === "";
      valores[nombre] = normalizar(nombre, vacio ? (POR_DEFECTO[nombre] ?? "") : dado);
    }

    if (await this.repository.existeCodigoItem(codigo)) {
      throw new ItemDuplicadoError(`El ítem ${formatoCodigoItem(codigo)} ya existe`);
    }
    await validarCodigos(this.repository, valores, valores);
    validarStock(valores, valores);
    await validarDuplicados(this.repository, 0, valores, valores);

    const id = await this.repository.create(codigo, valores, quien);
    return (await this.repository.getById(id)) as ItemDetalle;
  }
}
