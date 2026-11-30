import { TablaDefinicion, Uso } from "./TablaDefinicion";

export interface Registro {
  /** Código que digita el usuario en el alta; no se edita después. */
  codigo: string;
  /** Un valor por cada campo de la definición. */
  valores: Record<string, string>;
  /** Sólo en los hijos de una tabla jerárquica: código del padre. */
  padre?: string;
}

export interface RegistroPage {
  items: Registro[];
  total: number;
}

export interface TablaMaestraRepository {
  /*
   * En una tabla jerárquica, search y getByCodigo se limitan al nivel de la
   * definición: los padres, o los hijos del `padre` indicado (sin él, ninguno).
   */
  /** Busca por código o por cualquier campo (contiene, sin distinguir mayúsculas). Ordena por código. */
  search(def: TablaDefinicion, q: string, page: number, pageSize: number, padre?: string): Promise<RegistroPage>;
  /** Registro con exactamente ese código. */
  getByCodigo(def: TablaDefinicion, codigo: string, padre?: string): Promise<Registro | null>;
  /** Registro de CUALQUIER nivel cuyo código coincide sin distinguir mayúsculas (control de duplicados). */
  buscarPorCodigo(def: TablaDefinicion, codigo: string): Promise<Registro | null>;
  create(def: TablaDefinicion, registro: Registro): Promise<void>;
  /** Cambia los campos; ni el código ni el padre cambian. */
  update(def: TablaDefinicion, registro: Registro): Promise<void>;
  /** Cuántas filas usan ese código. */
  contarUsos(uso: Uso, codigo: string): Promise<number>;
  /** Borrado físico: las tablas no tienen columna de estado. */
  delete(def: TablaDefinicion, registro: Registro): Promise<void>;
}

/** Datos inválidos (obligatorios vacíos, largos excedidos). Responde 400. */
export class RegistroInvalidoError extends Error {}

/** El código ya existe. Responde 409. */
export class RegistroDuplicadoError extends Error {}

/** El registro está en uso y no se puede eliminar. Responde 409. */
export class RegistroEnUsoError extends Error {}

/** Tipo de tabla o código inexistente. Responde 404. */
export class RegistroNoEncontradoError extends Error {}
