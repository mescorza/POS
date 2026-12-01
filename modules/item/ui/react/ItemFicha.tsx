import * as React from "react";
import { CodigoDesc, ItemDetalle } from "../../infrastructure/ItemHttpGateway";
import { Borrador, CampoCodigo, CampoMaestro, CampoNumero, CampoOpcion, CampoTexto, OPCIONES } from "./itemBorrador";

/*
 * Las dos pantallas legacy de la ficha del ítem. Un campo sin columna asignada
 * en la especificación se dibuja vacío, ocupando su espacio. Con `Edicion`
 * presente, los campos modificables se pueden cambiar; el resto queda en lectura.
 */
export interface Edicion {
  /** El borrador tal como se abrió. */
  inicial: Borrador;
  borrador: Borrador;
  /** En un alta además se digita el Código Ítem. */
  alta: boolean;
  escribir: (campo: CampoTexto | CampoNumero | CampoCodigo, valor: string) => void;
}

export const EdicionContext = React.createContext<Edicion | null>(null);


/** Sí/No, estados y similares: el significado y, si no se conoce, el código. */
const texto = (c: CodigoDesc) => c.descripcion || c.codigo;

const numero = (v: number | null, decimales = 0) =>
  v === null ? "" : v.toLocaleString("es-CL", { minimumFractionDigits: decimales, maximumFractionDigits: 2 });

interface CajaProps {
  nombre: string;
  valor?: string;
  /** En caracteres; sin ancho ocupa lo que quede libre. */
  ancho?: number;
  /** Presente sólo si el campo se puede cambiar ahora. */
  campo?: string;
  /** Texto de ayuda que se muestra cuando el campo tiene el foco. */
  ayuda?: string;
  clase?: "maestro" | "opcion";
  largo?: number;
  onChange?: (valor: string) => void;
}

function Caja({ nombre, valor = "", ancho, campo, ayuda, clase, largo, onChange }: CajaProps) {
  const editando = React.useContext(EdicionContext) !== null;
  const color = !editando || campo ? "var(--pos-fg)" : "var(--pos-fg-dim)";
  return (
    <input
      readOnly={!onChange}
      // Al modificar, Tab recorre sólo lo que se puede cambiar.
      tabIndex={editando && !campo ? -1 : 0}
      aria-label={nombre}
      value={valor}
      title={valor || undefined}
      maxLength={largo}
      data-campo={campo}
      data-clase={clase}
      data-ayuda={ayuda}
      onChange={onChange && ((e) => onChange(e.target.value))}
      style={{
        background: "var(--pos-bg)",
        color,
        border: `1px solid ${editando && campo ? "var(--pos-fg)" : "var(--pos-fg-dim)"}`,
        fontFamily: "var(--pos-font)",
        fontSize: "inherit",
        padding: "1px 4px",
        width: ancho ? `calc(${ancho}ch + 10px)` : 0,
        flex: ancho ? "0 0 auto" : "1 1 0",
        minWidth: 0,
      }}
    />
  );
}

interface CampoProps {
  nombre: string;
  /** Lo que se muestra en consulta. */
  valor: string;
  ancho?: number;
}

function Texto({ campo, largo, ...caja }: CampoProps & { campo: CampoTexto; largo: number }) {
  const edicion = React.useContext(EdicionContext);
  if (!edicion) return <Caja {...caja} />;
  return (
    <Caja
      {...caja}
      campo={campo}
      largo={largo}
      valor={edicion.borrador.valores[campo]}
      onChange={(v) => edicion.escribir(campo, v)}
    />
  );
}

function Numero({ campo, entero, ...caja }: CampoProps & { campo: CampoNumero; entero?: boolean }) {
  const edicion = React.useContext(EdicionContext);
  if (!edicion) return <Caja {...caja} />;
  const noAdmitidos = entero ? /\D/g : /[^\d.,]/g;
  return (
    <Caja
      {...caja}
      campo={campo}
      largo={9}
      valor={edicion.borrador.valores[campo]}
      onChange={(v) => edicion.escribir(campo, v.replace(noAdmitidos, ""))}
    />
  );
}

/** Campo de valores fijos; `comoCodigo` muestra el valor y no su significado. */
function Elegible({ campo, comoCodigo, ...caja }: CampoProps & { campo: CampoOpcion; comoCodigo?: boolean }) {
  const edicion = React.useContext(EdicionContext);
  if (!edicion) return <Caja {...caja} />;
  const { opciones, vacio } = OPCIONES[campo];
  const actual = edicion.borrador.valores[campo];
  // Sin cambios se ve igual que en consulta, aunque el valor no esté entre las opciones.
  const mostrado =
    actual === edicion.inicial.valores[campo]
      ? caja.valor
      : comoCodigo
        ? actual
        : (opciones.find((o) => o.valor === actual)?.etiqueta ?? actual);
  const ayuda = `${caja.nombre}: ${opciones.map((o) => `${o.tecla} ${o.etiqueta}`).join(" · ")}${
    vacio ? " · Supr deja en blanco" : ""
  }`;
  return <Caja {...caja} campo={campo} clase="opcion" ayuda={ayuda} valor={mostrado} />;
}

/** Código que se elige en un pop-up; con `conNombre`, seguido de su descripción. */
function DeMaestro({
  campo,
  nombre,
  ver,
  ancho,
  conNombre,
}: {
  campo: CampoMaestro;
  nombre: string;
  ver: CodigoDesc;
  ancho: number;
  conNombre?: boolean;
}) {
  const edicion = React.useContext(EdicionContext);
  const { codigo, descripcion } = edicion ? edicion.borrador.maestros[campo] : ver;
  return (
    <>
      <Caja
        nombre={`Código ${nombre}`}
        valor={codigo}
        ancho={ancho}
        campo={edicion ? campo : undefined}
        clase="maestro"
        ayuda={`${nombre}: Enter o F2 elige de la lista`}
      />
      {conNombre && <Caja nombre={nombre} valor={descripcion} />}
    </>
  );
}

function Etiqueta({ children, ancho }: { children: React.ReactNode; ancho?: number }) {
  return (
    <span style={{ width: ancho ? `${ancho}ch` : undefined, flexShrink: 0, whiteSpace: "nowrap" }}>{children}</span>
  );
}

/** Ancho de las etiquetas de la primera columna y de la segunda, en caracteres. */
const IZQ = 15;
const DER = 15;

function Fila({ children }: { children: React.ReactNode }) {
  return <div style={{ display: "flex", gap: 6, alignItems: "center", marginBottom: 3 }}>{children}</div>;
}

/** Fila repartida en las dos columnas de la pantalla legacy. */
function Columnas({ izquierda, derecha }: { izquierda: React.ReactNode; derecha: React.ReactNode }) {
  return (
    <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr) minmax(0, 1fr)", columnGap: 18 }}>
      <Fila>{izquierda}</Fila>
      <Fila>{derecha}</Fila>
    </div>
  );
}

function CodigoItem({
  campo,
  nombre,
  valor,
  digitable,
}: {
  campo: CampoCodigo;
  nombre: string;
  valor: string;
  digitable: boolean;
}) {
  const edicion = React.useContext(EdicionContext);
  if (!edicion?.alta) return <Caja nombre={nombre} valor={valor} ancho={4} />;
  if (!digitable) return <Caja nombre={nombre} valor={edicion.borrador.valores[campo]} ancho={4} />;
  const noAdmitidos = campo === "codItem1" ? /[^A-Z0-9]/g : /\D/g;
  return (
    <Caja
      nombre={nombre}
      ancho={4}
      campo={campo}
      largo={3}
      ayuda={campo === "codItem1" ? "Código Ítem: 3 letras o números" : "Código Ítem: número de 1 a 999"}
      valor={edicion.borrador.valores[campo]}
      onChange={(v) => edicion.escribir(campo, v.toUpperCase().replace(noAdmitidos, ""))}
    />
  );
}

/** Código Ítem y Fecha Incorporación encabezan las dos pantallas. */
function Identificacion({ item, digitable = false }: { item: ItemDetalle; digitable?: boolean }) {
  return (
    <Columnas
      izquierda={
        <>
          <Etiqueta ancho={IZQ}>Código Ítem</Etiqueta>
          <CodigoItem campo="codItem1" nombre="Código Ítem 1" valor={item.codItem1} digitable={digitable} />
          <span>-</span>
          <CodigoItem campo="codItem2" nombre="Código Ítem 2" valor={item.codItem2} digitable={digitable} />
        </>
      }
      derecha={
        <>
          <Etiqueta ancho={DER}>Fecha Incorp.</Etiqueta>
          <Caja nombre="Fecha Incorporación" valor={item.fechaIncorporacion} ancho={10} />
        </>
      }
    />
  );
}

/** Acompaña al código elegido; sin cambios muestra la de su tabla. */
function DescripcionRotacion({ item }: { item: ItemDetalle }) {
  const edicion = React.useContext(EdicionContext);
  const actual = edicion?.borrador.valores.rotLogistica;
  const sinCambio = !edicion || actual === edicion.inicial.valores.rotLogistica;
  const valor = sinCambio
    ? item.rotLogistica.descripcion
    : (OPCIONES.rotLogistica.opciones.find((o) => o.valor === actual)?.etiqueta ?? "");
  return <Caja nombre="Descripción Rotación Logística" valor={valor} ancho={7} />;
}

/** Pantalla 1 (SAAD011): atributos comerciales y logísticos. */
export function FichaComercial({ item }: { item: ItemDetalle }) {
  return (
    <>
      <Identificacion item={item} digitable />
      <Fila>
        <Etiqueta ancho={IZQ}>Desc. Corta</Etiqueta>
        <Texto campo="descripcion" nombre="Desc. Corta" valor={item.descripcion} largo={40} />
        <Elegible campo="estado" nombre="Estado" valor={texto(item.estado)} ancho={10} />
      </Fila>
      <Columnas
        izquierda={
          <>
            <Etiqueta ancho={IZQ}>Desc. Extend.</Etiqueta>
            <Caja nombre="Desc. Extendida" valor={item.lineasDescExtendida > 0 ? "Sí" : ""} ancho={3} />
          </>
        }
        derecha={
          <>
            <Etiqueta ancho={DER}>Item WEB ?</Etiqueta>
            <Elegible campo="itemWeb" nombre="Item Web" valor={texto(item.itemWeb)} ancho={3} />
            <Etiqueta>Desc. Web</Etiqueta>
            <Caja nombre="Desc. Web" ancho={3} />
          </>
        }
      />
      <Columnas
        izquierda={
          <>
            <Etiqueta ancho={IZQ}>Código Empresa</Etiqueta>
            <Texto campo="codEmpresa" nombre="Código Empresa" valor={item.codEmpresa} largo={20} />
          </>
        }
        derecha={
          <>
            <Etiqueta ancho={DER}>C.Universal</Etiqueta>
            <Texto campo="codUniversal" nombre="Código Universal" valor={item.codUniversal} largo={20} />
          </>
        }
      />
      <Columnas
        izquierda={
          <>
            <Etiqueta ancho={IZQ}>Cod. Fábrica</Etiqueta>
            <Caja nombre="Código Fábrica" />
          </>
        }
        derecha={
          <>
            <Etiqueta ancho={DER}>Otros OEM</Etiqueta>
            <Caja nombre="Otros OEM" ancho={3} />
          </>
        }
      />
      <Fila>
        <Etiqueta ancho={IZQ}>Proveedor</Etiqueta>
        <DeMaestro campo="proveedorId" nombre="Proveedor" ver={item.proveedor} ancho={10} conNombre />
      </Fila>
      <Columnas
        izquierda={
          <>
            <Etiqueta ancho={IZQ}>Cod. Proveed.</Etiqueta>
            <Texto campo="codProveedor" nombre="Código Proveedor" valor={item.codProveedor} largo={20} />
          </>
        }
        derecha={
          <>
            <Etiqueta ancho={DER}>Cod. U.P.C.</Etiqueta>
            <Caja nombre="Código UPC" />
          </>
        }
      />
      <Columnas
        izquierda={
          <>
            <Etiqueta ancho={IZQ}>Otr. Proveeds.</Etiqueta>
            <Caja nombre="Otros Proveedores" ancho={3} />
          </>
        }
        derecha={
          <>
            <Etiqueta ancho={DER}>Cod. Clntes</Etiqueta>
            <Caja nombre="Códigos Clientes" ancho={3} />
            <Etiqueta>Origen</Etiqueta>
            <DeMaestro campo="origen" nombre="Origen" ver={item.origen} ancho={4} />
          </>
        }
      />
      <Fila>
        <Etiqueta ancho={IZQ}>Cod.Aplicación</Etiqueta>
        <DeMaestro campo="aplicacion" nombre="Aplicación" ver={item.aplicacion} ancho={4} conNombre />
        <Etiqueta>Modelos</Etiqueta>
        <Caja nombre="Modelos" ancho={3} />
      </Fila>
      <Fila>
        <Etiqueta ancho={IZQ}>Medida</Etiqueta>
        <Etiqueta>Peso</Etiqueta>
        <Numero campo="peso" nombre="Peso" valor={numero(item.peso)} />
        <Etiqueta>Alto</Etiqueta>
        <Numero campo="alto" nombre="Alto" valor={numero(item.alto)} />
        <Etiqueta>Largo</Etiqueta>
        <Numero campo="largo" nombre="Largo" valor={numero(item.largo)} />
        <Etiqueta>Ancho</Etiqueta>
        <Numero campo="ancho" nombre="Ancho" valor={numero(item.ancho)} />
        <Etiqueta>Oferta ?</Etiqueta>
        <Caja nombre="Oferta" ancho={3} />
      </Fila>
      <Fila>
        <Etiqueta ancho={IZQ}>Tipo de Ítem</Etiqueta>
        <DeMaestro campo="tipoItem" nombre="Tipo de Ítem" ver={item.tipoItem} ancho={2} conNombre />
        <Etiqueta>Rot. Logística</Etiqueta>
        <Elegible
          campo="rotLogistica"
          nombre="Rotación Logística"
          valor={item.rotLogistica.codigo}
          ancho={2}
          comoCodigo
        />
        <DescripcionRotacion item={item} />
      </Fila>
      <Fila>
        <Etiqueta ancho={IZQ}>Índice Marca</Etiqueta>
        <Caja nombre="Índice Marca 1" ancho={3} />
        <Caja nombre="Descripción Índice Marca 1" />
        <span>|</span>
        <Caja nombre="Índice Marca 2" ancho={3} />
        <Caja nombre="Descripción Índice Marca 2" />
      </Fila>
      <Fila>
        <Etiqueta ancho={IZQ}>Fam y Sub-Fam</Etiqueta>
        <DeMaestro campo="familia" nombre="Familia" ver={item.familia} ancho={3} conNombre />
        <span>|</span>
        <DeMaestro campo="subfamilia" nombre="Sub-Familia" ver={item.subfamilia} ancho={3} conNombre />
      </Fila>
      <Columnas
        izquierda={
          <>
            <Etiqueta ancho={IZQ}>Rot. Comercial</Etiqueta>
            <Caja nombre="Rotación Comercial" ancho={3} />
          </>
        }
        derecha={
          <>
            <Etiqueta ancho={DER}>Stock Máx.Pick.</Etiqueta>
            <Caja nombre="Stock Máximo de Picking" ancho={10} />
          </>
        }
      />
      <Columnas
        izquierda={
          <>
            <Etiqueta ancho={IZQ}>Calidad</Etiqueta>
            <Caja nombre="Calidad" ancho={3} />
          </>
        }
        derecha={
          <>
            <Etiqueta ancho={DER}>Procedencia</Etiqueta>
            <Elegible campo="procedencia" nombre="Procedencia" valor={texto(item.procedencia)} />
          </>
        }
      />
      <Columnas
        izquierda={
          <>
            <Etiqueta ancho={IZQ}>Stock Mínimo</Etiqueta>
            <Numero campo="stockMinimo" nombre="Stock Mínimo" valor={numero(item.stockMinimo)} ancho={10} />
          </>
        }
        derecha={
          <>
            <Etiqueta ancho={DER}>Fecha de Costo</Etiqueta>
            <Caja nombre="Fecha de Costo" valor={item.fechaCosto} ancho={10} />
          </>
        }
      />
      <Columnas
        izquierda={
          <>
            <Etiqueta ancho={IZQ}>Stock Máximo</Etiqueta>
            <Numero campo="stockMaximo" nombre="Stock Máximo" valor={numero(item.stockMaximo)} ancho={10} />
            <Etiqueta>x Suc</Etiqueta>
            <Caja nombre="Stock por Sucursal" ancho={3} />
          </>
        }
        derecha={
          <>
            <Etiqueta ancho={DER}>Costo Promedio</Etiqueta>
            <Caja nombre="Costo Promedio" valor={numero(item.costoPromedio, 2)} ancho={14} />
          </>
        }
      />
    </>
  );
}

/** Pantalla 2 (SAAD065): atributos físicos, logísticos y tributarios. */
export function FichaFisica({ item }: { item: ItemDetalle }) {
  const medida = (etiqueta: string, campo: CampoNumero, valor: number | null) => (
    <>
      <Etiqueta>{etiqueta}</Etiqueta>
      <Numero campo={campo} nombre={etiqueta} valor={numero(valor)} />
    </>
  );
  // Aquí son de sólo lectura, pero reflejan lo cambiado en la pantalla 1.
  const edicion = React.useContext(EdicionContext);
  const descripcion = edicion?.borrador.valores.descripcion ?? item.descripcion;
  const estado =
    edicion && edicion.borrador.valores.estado !== edicion.inicial.valores.estado
      ? (OPCIONES.estado.opciones.find((o) => o.valor === edicion.borrador.valores.estado)?.etiqueta ?? "")
      : texto(item.estado);
  return (
    <>
      <Identificacion item={item} />
      <Fila>
        <Etiqueta ancho={IZQ}>Desc. Corta</Etiqueta>
        <Caja nombre="Desc. Corta" valor={descripcion} />
        <Caja nombre="Estado" valor={estado} ancho={10} />
      </Fila>
      <div style={{ height: 12 }} />
      <Fila>
        <Etiqueta ancho={IZQ}>Contr.Saldos ?</Etiqueta>
        <Caja nombre="Controla Saldos" valor={texto(item.controlaSaldos)} ancho={3} />
      </Fila>
      <Columnas
        izquierda={
          <>
            <Etiqueta ancho={IZQ}>Seriado ?</Etiqueta>
            <Elegible campo="seriado" nombre="Seriado" valor={texto(item.seriado)} ancho={3} />
          </>
        }
        derecha={
          <>
            <Etiqueta ancho={DER}>Días Reposic.</Etiqueta>
            <Numero
              campo="diasReposicion"
              nombre="Días de Reposición"
              valor={numero(item.diasReposicion)}
              ancho={6}
              entero
            />
          </>
        }
      />
      <Fila>
        {medida("Peso (Kg)", "peso", item.peso)}
        {medida("Alto (Cm)", "alto", item.alto)}
        {medida("Ancho (Cm)", "ancho", item.ancho)}
        {medida("Largo (Cm)", "largo", item.largo)}
      </Fila>
      <Columnas
        izquierda={
          <>
            <Etiqueta ancho={IZQ}>Lealtad Com. ?</Etiqueta>
            <Elegible campo="lealtadComercial" nombre="Lealtad Comercial" valor={texto(item.lealtadComercial)} ancho={3} />
          </>
        }
        derecha={
          <>
            <Etiqueta ancho={DER}>Pos.Arancelac.</Etiqueta>
            <Caja nombre="Posición Arancelaria" />
          </>
        }
      />
      <Fila>
        <Etiqueta ancho={IZQ}>Cta. Contable</Etiqueta>
        <Caja nombre="Cuenta Contable" ancho={10} />
        <Caja nombre="Descripción Cuenta Contable" />
      </Fila>
      <Fila>
        <Etiqueta ancho={IZQ}>Gravado IVA ?</Etiqueta>
        <Elegible campo="gravadoIva" nombre="Gravado IVA" valor={texto(item.gravadoIva)} ancho={3} />
      </Fila>
    </>
  );
}
