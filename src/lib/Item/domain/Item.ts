/**
 * Ítem/Producto sobre pos.item (spec: docs/items_mantenedor.md). Las tablas se
 * usan tal como están; los campos de pantalla sin columna asignada no viajan.
 */

/** Código guardado en el ítem y su significado (vacío si no se conoce). */
export interface CodigoDesc {
  codigo: string;
  descripcion: string;
}

export interface ItemListado {
  id: number;
  /** coditem1-coditem2, p. ej. 016-334. */
  codigoItem: string;
  codEmpresa: string;
  descripcion: string;
  /** Código del proveedor principal. */
  proveedor: string;
  estado: CodigoDesc;
}

export interface ItemSearchResult {
  items: ItemListado[];
  total: number;
  page: number;
  pageSize: number;
}

export interface ItemDetalle {
  id: number;
  codItem1: string;
  codItem2: string;
  /** dd/mm/aaaa, o vacío si no tiene. */
  fechaIncorporacion: string;
  descripcion: string;
  estado: CodigoDesc;
  itemWeb: CodigoDesc;
  codEmpresa: string;
  codUniversal: string;
  proveedor: CodigoDesc;
  proveedorId: number;
  /** Código del ítem según el proveedor. */
  codProveedor: string;
  origen: CodigoDesc;
  aplicacion: CodigoDesc;
  peso: number | null;
  alto: number | null;
  largo: number | null;
  ancho: number | null;
  tipoItem: CodigoDesc;
  rotLogistica: CodigoDesc;
  familia: CodigoDesc;
  subfamilia: CodigoDesc;
  procedencia: CodigoDesc;
  stockMinimo: number | null;
  stockMaximo: number | null;
  fechaCosto: string;
  costoPromedio: number | null;
  controlaSaldos: CodigoDesc;
  seriado: CodigoDesc;
  diasReposicion: number | null;
  lealtadComercial: CodigoDesc;
  gravadoIva: CodigoDesc;
  /** Líneas de descripción extendida; 0 = no tiene. */
  lineasDescExtendida: number;
}

type Significados = Readonly<Record<string, string>>;

/*
 * Códigos sin tabla propia. Salen de la especificación y de las pantallas
 * legacy; un valor que no figure aquí se muestra tal como está grabado.
 */
export const ESTADOS: Significados = { V: "Vigente", O: "Obsoleto", E: "Eliminado", I: "Inactivo" };
export const SI_NO: Significados = { S: "Sí", N: "No" };
export const SERIADO: Significados = { "1": "Sí", "0": "No" };
export const PROCEDENCIAS: Significados = { I: "Importado", N: "Nacional", S: "Sin Corrección" };
export const ROTACIONES: Significados = { A: "Alta", M: "Media", B: "Baja" };

export function conSignificado(codigo: string, significados: Significados): CodigoDesc {
  return { codigo, descripcion: significados[codigo.toUpperCase()] ?? "" };
}
