import { CodigoDesc, ItemCambios, ItemDetalle } from "../../infrastructure/ItemHttpGateway";

/*
 * Borrador del alta y la modificación: el texto de cada campo mientras se edita. Las
 * reglas las aplica el backend (src/lib/Item).
 */

/** Campos que se eligen de un maestro (pop-up). */
export type CampoMaestro = "proveedorId" | "origen" | "aplicacion" | "tipoItem" | "familia" | "subfamilia";
/** Campos de valores fijos, que se fijan con una tecla. */
export type CampoOpcion =
  | "estado"
  | "itemWeb"
  | "rotLogistica"
  | "procedencia"
  | "seriado"
  | "lealtadComercial"
  | "gravadoIva";
export type CampoNumero = "peso" | "alto" | "largo" | "ancho" | "stockMinimo" | "stockMaximo" | "diasReposicion";
export type CampoTexto = "descripcion" | "codEmpresa" | "codUniversal" | "codProveedor";
/** El Código Ítem sólo se digita en el alta. */
export type CampoCodigo = "codItem1" | "codItem2";
export type CampoEditable = CampoMaestro | CampoOpcion | CampoNumero | CampoTexto | CampoCodigo;

export interface Borrador {
  valores: Record<CampoEditable, string>;
  /** Código y nombre a mostrar de los campos elegidos de un maestro. */
  maestros: Record<CampoMaestro, CodigoDesc>;
}

interface Opcion {
  tecla: string;
  valor: string;
  etiqueta: string;
}

const op = (tecla: string, etiqueta: string, valor = tecla): Opcion => ({ tecla, etiqueta, valor });
const SI_NO = [op("S", "Sí"), op("N", "No")];

export const OPCIONES: Record<CampoOpcion, { opciones: Opcion[]; vacio: boolean }> = {
  estado: { opciones: [op("V", "Vigente"), op("O", "Obsoleto"), op("I", "Inactivo")], vacio: false },
  itemWeb: { opciones: SI_NO, vacio: true },
  rotLogistica: { opciones: [op("A", "Alta"), op("M", "Media"), op("B", "Baja")], vacio: true },
  procedencia: {
    opciones: [op("I", "Importado"), op("N", "Nacional"), op("S", "Sin Corrección")],
    vacio: true,
  },
  seriado: { opciones: [op("S", "Sí", "1"), op("N", "No", "0")], vacio: false },
  lealtadComercial: { opciones: SI_NO, vacio: true },
  gravadoIva: { opciones: SI_NO, vacio: true },
};

/** Maestros que admiten quedar en blanco. */
export const MAESTROS_OPCIONALES: readonly CampoMaestro[] = ["origen", "aplicacion", "familia", "subfamilia"];

const numero = (v: number | null) => (v === null ? "" : String(v).replace(".", ","));

export function borradorDe(item: ItemDetalle): Borrador {
  return {
    valores: {
      codItem1: item.codItem1,
      codItem2: item.codItem2,
      descripcion: item.descripcion,
      estado: item.estado.codigo,
      itemWeb: item.itemWeb.codigo,
      codEmpresa: item.codEmpresa,
      codUniversal: item.codUniversal,
      proveedorId: item.proveedorId ? String(item.proveedorId) : "",
      codProveedor: item.codProveedor,
      origen: item.origen.codigo,
      aplicacion: item.aplicacion.codigo,
      peso: numero(item.peso),
      alto: numero(item.alto),
      largo: numero(item.largo),
      ancho: numero(item.ancho),
      tipoItem: item.tipoItem.codigo,
      rotLogistica: item.rotLogistica.codigo,
      familia: item.familia.codigo,
      subfamilia: item.subfamilia.codigo,
      procedencia: item.procedencia.codigo,
      stockMinimo: numero(item.stockMinimo),
      stockMaximo: numero(item.stockMaximo),
      seriado: item.seriado.codigo,
      diasReposicion: numero(item.diasReposicion),
      lealtadComercial: item.lealtadComercial.codigo,
      gravadoIva: item.gravadoIva.codigo,
    },
    maestros: {
      proveedorId: item.proveedor,
      origen: item.origen,
      aplicacion: item.aplicacion,
      tipoItem: item.tipoItem,
      familia: item.familia,
      subfamilia: item.subfamilia,
    },
  };
}

const SIN_ELEGIR: CodigoDesc = { codigo: "", descripcion: "" };

const hoy = () => {
  const d = new Date();
  const dos = (n: number) => String(n).padStart(2, "0");
  return `${dos(d.getDate())}/${dos(d.getMonth() + 1)}/${d.getFullYear()}`;
};

/**
 * Ficha en blanco de un alta, con lo que la base y el backend ponen por defecto:
 * fecha de hoy, Estado Vigente y Seriado No.
 */
export const itemNuevo = (): ItemDetalle => ({
  id: 0,
  codItem1: "",
  codItem2: "",
  fechaIncorporacion: hoy(),
  descripcion: "",
  estado: { codigo: "V", descripcion: "Vigente" },
  itemWeb: SIN_ELEGIR,
  codEmpresa: "",
  codUniversal: "",
  proveedor: SIN_ELEGIR,
  proveedorId: 0,
  codProveedor: "",
  origen: SIN_ELEGIR,
  aplicacion: SIN_ELEGIR,
  peso: null,
  alto: null,
  largo: null,
  ancho: null,
  tipoItem: SIN_ELEGIR,
  rotLogistica: SIN_ELEGIR,
  familia: SIN_ELEGIR,
  subfamilia: SIN_ELEGIR,
  procedencia: SIN_ELEGIR,
  stockMinimo: null,
  stockMaximo: null,
  fechaCosto: "",
  costoPromedio: null,
  controlaSaldos: SIN_ELEGIR,
  seriado: { codigo: "0", descripcion: "No" },
  diasReposicion: null,
  lealtadComercial: SIN_ELEGIR,
  gravadoIva: SIN_ELEGIR,
  lineasDescExtendida: 0,
});

/** Asigna lo elegido; cambiar de familia deja en blanco la sub-familia. */
export function elegir(b: Borrador, campo: CampoMaestro, valor: string, mostrar: CodigoDesc): Borrador {
  const nuevo: Borrador = {
    valores: { ...b.valores, [campo]: valor },
    maestros: { ...b.maestros, [campo]: mostrar },
  };
  if (campo === "familia" && valor !== b.valores.familia) {
    return elegir(nuevo, "subfamilia", "", { codigo: "", descripcion: "" });
  }
  return nuevo;
}

/** Lo que difiere de como se abrió el ítem: es lo único que se envía. */
export function cambiosDe(inicial: Borrador, actual: Borrador): ItemCambios {
  const cambios: ItemCambios = {};
  for (const campo of Object.keys(actual.valores) as CampoEditable[]) {
    if (actual.valores[campo] !== inicial.valores[campo]) cambios[campo] = actual.valores[campo];
  }
  return cambios;
}
