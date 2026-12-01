/**
 * Qué se puede modificar de un ítem y qué admite cada campo
 * (spec: docs/items_mantenedor.md). Es una lista CERRADA: los nombres de columna
 * que llegan al SQL salen sólo de aquí. Los largos son los de las columnas.
 */
export type Maestro = "origen" | "aplicacion" | "tipoItem" | "familia" | "subfamilia";

export type Regla =
  /** `mayusculas`: es un código. `sinValor`: qué se graba al dejarlo vacío. */
  | { clase: "texto"; largo: number; mayusculas?: boolean; obligatorio?: boolean; sinValor?: null }
  | { clase: "numero"; maximo: number; entero?: boolean }
  /** Uno de los valores fijos; `vacio` indica que se puede dejar en blanco. */
  | { clase: "opcion"; valores: readonly string[]; vacio?: boolean }
  /** Código que debe existir en su tabla. */
  | { clase: "maestro"; maestro: Maestro; obligatorio?: boolean }
  | { clase: "proveedor" };

export interface CampoModificable {
  columna: string;
  etiqueta: string;
  regla: Regla;
}

/** Máximo de las columnas numeric(8,2). */
const NUMERO = 999999.99;
const SI_O_NO: Regla = { clase: "opcion", valores: ["S", "N"], vacio: true };

const campo = (columna: string, etiqueta: string, regla: Regla): CampoModificable => ({ columna, etiqueta, regla });
const numero = (columna: string, etiqueta: string, entero = false) =>
  campo(columna, etiqueta, { clase: "numero", maximo: NUMERO, entero });

export const CAMPOS = {
  descripcion: campo("descripcion", "Desc. Corta", { clase: "texto", largo: 40, obligatorio: true }),
  // "E" (Eliminado) no se ofrece: eliminar está pendiente.
  estado: campo("codestado", "Estado", { clase: "opcion", valores: ["V", "O", "I"] }),
  itemWeb: campo("indweb", "Item WEB", SI_O_NO),
  codEmpresa: campo("codempresa", "Código Empresa", {
    clase: "texto",
    largo: 20,
    mayusculas: true,
    obligatorio: true,
  }),
  codUniversal: campo("codigouniversal", "C.Universal", {
    clase: "texto",
    largo: 20,
    mayusculas: true,
    sinValor: null,
  }),
  proveedorId: campo("proveedor_id", "Proveedor", { clase: "proveedor" }),
  codProveedor: campo("codigofabrica", "Cod. Proveed.", {
    clase: "texto",
    largo: 20,
    mayusculas: true,
    obligatorio: true,
  }),
  origen: campo("origen", "Origen", { clase: "maestro", maestro: "origen" }),
  aplicacion: campo("codigoaplicacion", "Cod.Aplicación", { clase: "maestro", maestro: "aplicacion" }),
  peso: numero("peso", "Peso"),
  alto: numero("altura", "Alto"),
  largo: numero("largo", "Largo"),
  ancho: numero("ancho", "Ancho"),
  tipoItem: campo("tipoitem", "Tipo de Ítem", { clase: "maestro", maestro: "tipoItem", obligatorio: true }),
  rotLogistica: campo("nivelrotacion", "Rot. Logística", { clase: "opcion", valores: ["A", "M", "B"], vacio: true }),
  familia: campo("codfamila", "Familia", { clase: "maestro", maestro: "familia" }),
  subfamilia: campo("codsubfamilia", "Sub-Familia", { clase: "maestro", maestro: "subfamilia" }),
  procedencia: campo("indprocedencia", "Procedencia", { clase: "opcion", valores: ["I", "N", "S"], vacio: true }),
  stockMinimo: numero("stockminimo", "Stock Mínimo"),
  stockMaximo: numero("stockmaximo", "Stock Máximo"),
  seriado: campo("indseriado", "Seriado", { clase: "opcion", valores: ["1", "0"] }),
  diasReposicion: numero("tiemporeposicion", "Días Reposición", true),
  lealtadComercial: campo("lealtadcomercial", "Lealtad Comercial", SI_O_NO),
  gravadoIva: campo("afectoiva", "Gravado IVA", SI_O_NO),
} as const;

export type NombreCampo = keyof typeof CAMPOS;

/** Valores ya validados, listos para grabar; sólo trae lo que cambia. */
export type Cambios = Partial<Record<NombreCampo, string | number | null>>;

export class ItemInvalidoError extends Error {}
export class ItemDuplicadoError extends Error {}
export class ItemNoEncontradoError extends Error {
  constructor() {
    super("Ítem no encontrado");
  }
}

/**
 * Valida y normaliza el valor escrito en un campo. La existencia de códigos y
 * proveedores y las reglas entre campos se comprueban en el caso de uso.
 */
export function normalizar(nombre: NombreCampo, entrada: unknown): string | number | null {
  const { etiqueta, regla } = CAMPOS[nombre];
  if (entrada !== null && typeof entrada !== "string" && typeof entrada !== "number") {
    throw new ItemInvalidoError(`${etiqueta}: valor inválido`);
  }
  const texto = entrada === null ? "" : String(entrada).trim();

  switch (regla.clase) {
    case "texto": {
      if (!texto) {
        if (regla.obligatorio) throw new ItemInvalidoError(`${etiqueta} es obligatorio`);
        return regla.sinValor === null ? null : "";
      }
      const valor = regla.mayusculas ? texto.toUpperCase() : texto;
      if (valor.length > regla.largo) {
        throw new ItemInvalidoError(`${etiqueta} admite hasta ${regla.largo} caracteres`);
      }
      return valor;
    }
    case "numero": {
      if (!texto) return null;
      const formato = regla.entero ? /^\d+$/ : /^\d+([.,]\d{1,2})?$/;
      const valor = Number(texto.replace(",", "."));
      if (!formato.test(texto) || valor > regla.maximo) {
        throw new ItemInvalidoError(
          regla.entero
            ? `${etiqueta} debe ser un número entero desde 0`
            : `${etiqueta} debe ser un número desde 0, con hasta 2 decimales (máximo 999999,99)`
        );
      }
      return valor;
    }
    case "opcion": {
      const valor = texto.toUpperCase();
      if (!valor && regla.vacio) return "";
      if (!regla.valores.includes(valor)) {
        throw new ItemInvalidoError(`${etiqueta} admite: ${regla.valores.join(", ")}`);
      }
      return valor;
    }
    case "maestro": {
      if (!texto && regla.obligatorio) throw new ItemInvalidoError(`${etiqueta} es obligatorio`);
      return texto.toUpperCase();
    }
    case "proveedor": {
      const id = Number(texto);
      if (!/^\d+$/.test(texto) || id <= 0 || id > 2147483647) {
        throw new ItemInvalidoError("Debe elegir un Proveedor");
      }
      return id;
    }
  }
}
