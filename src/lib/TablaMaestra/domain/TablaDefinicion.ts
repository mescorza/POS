/**
 * Tablas del esquema `pos` que atiende el mantenedor genérico
 * (spec: docs/mantenedores_items.md). Es una lista CERRADA: los nombres de tabla
 * y columna que llegan al SQL salen sólo de aquí, nunca de la petición. Los
 * largos son los de las columnas reales (las tablas no se modifican). Títulos y
 * etiquetas son los de las pantallas legacy.
 */
export interface CampoDefinicion {
  /** Columna de la tabla; también es la clave del valor en la API. */
  nombre: string;
  /** Etiqueta de la pantalla. */
  etiqueta: string;
  /** Máximo de caracteres (o de dígitos, si es entero). */
  largo: number;
  /** Un campo opcional que queda vacío se graba como NULL. */
  obligatorio: boolean;
  /** Columna numérica: sólo acepta enteros desde 0. */
  entero?: boolean;
}

/**
 * Tabla de dos niveles: padres e hijos comparten tabla y clave, así que un código
 * no se puede repetir entre ellos. Cada nivel tiene su propio mantenedor.
 */
export interface Jerarquia {
  /** Columna con el código del padre; NULL en los padres. */
  columnaPadre: string;
  /** true en el mantenedor de hijos (sub-familias, sub-grupos). */
  esHijo: boolean;
  /** Mantenedor de los padres. */
  tipoPadre: string;
  nombrePadre: string;
  nombreHijo: string;
}

/** Lugar donde se usa el código: un registro en uso no se puede eliminar. */
export interface Uso {
  tabla: string;
  columna: string;
  /** Cómo se nombra al usuario lo que está usando el código. */
  nombre: string;
}

export interface TablaDefinicion {
  /** Identificador en la API: /tablas/:tipo */
  tipo: string;
  /** Título de la pantalla. */
  titulo: string;
  tabla: string;
  columnaCodigo: string;
  etiquetaCodigo: string;
  largoCodigo: number;
  campos: CampoDefinicion[];
  jerarquia?: Jerarquia;
  /*
   * La base sólo declara las llaves padre-hijo de familia y grupo; cualquier otro
   * uso hay que anotarlo aquí cuando exista una tabla que guarde estos códigos.
   */
  usos?: Uso[];
}

const texto = (nombre: string, etiqueta: string, largo = 100): CampoDefinicion => ({
  nombre,
  etiqueta,
  largo,
  obligatorio: true,
});
const descripcion = texto("descripcion", "Descripción");

function tabla(
  tipo: string,
  titulo: string,
  columnaCodigo: string,
  etiquetaCodigo: string,
  largoCodigo: number,
  campos: CampoDefinicion[] = [descripcion]
): TablaDefinicion {
  return { tipo, titulo, tabla: `pos.${tipo}`, columnaCodigo, etiquetaCodigo, largoCodigo, campos };
}

/** Los dos mantenedores de una tabla jerárquica: el de padres y el de hijos. */
function dosNiveles(
  padres: TablaDefinicion,
  hijos: { tipo: string; titulo: string; etiquetaCodigo: string },
  nombres: { columnaPadre: string; nombrePadre: string; nombreHijo: string }
): TablaDefinicion[] {
  const jerarquia = { ...nombres, tipoPadre: padres.tipo };
  const hijosDelPadre = { tabla: padres.tabla, columna: nombres.columnaPadre, nombre: `${nombres.nombreHijo}s` };
  return [
    { ...padres, jerarquia: { ...jerarquia, esHijo: false }, usos: [hijosDelPadre] },
    { ...padres, ...hijos, jerarquia: { ...jerarquia, esHijo: true } },
  ];
}

const DEFINICIONES: TablaDefinicion[] = [
  tabla("tipoitems", "MANTENCIÓN DE TIPOS DE ÍTEMS", "tipoitems_id", "Código", 1, [texto("descripcion", "Nombre")]),
  tabla("indice_marca", "MANTENCIÓN ÍNDICE DE MARCA", "indicem_id", "Índice de Marca", 2),
  tabla("marca_producto", "MANTENCIÓN CÓDIGOS MARCA-PRODUCTO", "marcap_id", "1er Carácter del Producto", 2, [
    texto("nombre", "Nombre de la Marca"),
  ]),
  tabla("aplicacion", "MANTENCIÓN CÓDIGOS DE APLICACIÓN", "aplicacion_id", "Código Aplicación", 3),
  tabla("nivel_rotacion", "MANTENCIÓN NIVELES DE ROTACIÓN", "nivelr_id", "Código de Nivel", 3, [
    { nombre: "dias_stock_minimo", etiqueta: "Días Stock Mínimo", largo: 9, obligatorio: true, entero: true },
    { ...descripcion, obligatorio: false },
  ]),
  tabla("medio_transporte", "MANTENCIÓN MEDIOS DE TRANSPORTE", "mediot_id", "Código Transporte", 3),
  tabla("tipo_precio", "MANTENCIÓN TIPOS DE PRECIO", "tipopre_id", "Código Tipo de Precio", 1),
  {
    ...tabla("moneda", "MANTENCIÓN DE MONEDAS", "moneda_id", "Código Moneda", 1, [
      texto("nombre", "Nombre"),
      { ...texto("abreviatura", "Abreviatura", 3), obligatorio: false },
    ]),
    usos: [{ tabla: "pos.proveedor", columna: "codmoneda", nombre: "Proveedores" }],
  },
  tabla("ubicacion_embarque", "MANTENCIÓN UBICACIONES DE EMBARQUE", "ubicacionemb_id", "Cód. de Ubicación", 1),
  tabla("unidad_medida", "MANTENCIÓN DE UNIDADES DE MEDIDA", "unidadmed_id", "Código de Unidad", 1),
  tabla("origen", "MANTENCIÓN DE ORÍGENES", "origen_id", "Código Origen", 3),
  tabla("clasificacion_proveedor", "MANTENCIÓN CLASIFICACIÓN DE PROVEEDORES", "clasificacionp_id", "Código", 3),
  tabla("categoria_proveedor", "MANTENCIÓN CATEGORÍAS DE PROVEEDORES", "categoriap_id", "Código", 2),
  ...dosNiveles(
    tabla("familia", "MANTENCIÓN DE FAMILIAS", "familia_id", "Código de Familia", 3),
    { tipo: "subfamilia", titulo: "MANTENCIÓN DE SUB-FAMILIAS", etiquetaCodigo: "Sub-Familia" },
    { columnaPadre: "familia_padre_id", nombrePadre: "Familia", nombreHijo: "Sub-Familia" }
  ),
  ...dosNiveles(
    tabla("grupo", "MANTENCIÓN GRUPOS DE ÍTEMS", "grupo_id", "Código Grupo", 3),
    { tipo: "subgrupo", titulo: "MANTENCIÓN SUBGRUPOS DE ÍTEMS", etiquetaCodigo: "SubGrupo" },
    { columnaPadre: "grupo_padre_id", nombrePadre: "Grupo", nombreHijo: "SubGrupo" }
  ),
];

const TABLAS = new Map(DEFINICIONES.map((d) => [d.tipo, d]));

export const definiciones = (): readonly TablaDefinicion[] => DEFINICIONES;

export function definicionDe(tipo: string): TablaDefinicion | undefined {
  return TABLAS.get(tipo);
}
