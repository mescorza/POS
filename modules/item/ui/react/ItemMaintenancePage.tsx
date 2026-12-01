import * as React from "react";
import { PosTerminalShell } from "../../../../shared/ui/pos-terminal/PosTerminalShell";
import { PosFunctionKeyBar } from "../../../../shared/ui/pos-terminal/PosFunctionKeyBar";
import { PosField } from "../../../../shared/ui/pos-terminal/PosField";
import { PosErrorPopup } from "../../../../shared/ui/pos-terminal/PosErrorPopup";
import { PosLookupPopup, LookupRow } from "../../../../shared/ui/pos-terminal/PosLookupPopup";
import { ItemDetalle, ItemHttpGateway, ItemSearchResult } from "../../infrastructure/ItemHttpGateway";
import { ItemDescExtendida, Resultado } from "./ItemDescExtendida";
import { Edicion, EdicionContext, FichaComercial, FichaFisica } from "./ItemFicha";
import {
  Borrador,
  borradorDe,
  CampoMaestro,
  CampoOpcion,
  cambiosDe,
  elegir,
  itemNuevo,
  MAESTROS_OPCIONALES,
  OPCIONES,
} from "./itemBorrador";
import { MAESTROS, buscarEnMaestro } from "./itemMaestros";

/**
 * Maestros Centrales > Mantenedor de Items/Productos > Mantención de
 * Items/Productos (spec: docs/items_mantenedor.md). Consulta, alta y modificación.
 *
 * Lista paginada en servidor + búsqueda F2 por Código Ítem, Código Empresa o
 * Descripción. Enter abre la ficha; AvPág/RePág alterna sus dos pantallas.
 * F6 crea un ítem, F7 abre su descripción extendida, F4 modifica y F5 (o F1) graba. Al editar: Enter avanza; en un
 * campo de maestro Enter/F2 abre la lista; los de valores fijos se cambian con
 * una tecla.
 * F3 elimina el ítem de forma lógica: lo deja Inactivo (y, si ya lo está, lo
 * reactiva como Vigente), pidiendo confirmación.
 */
export interface ItemMaintenancePageProps {
  onBack: () => void;
  /** Nombre del usuario de la sesión; queda como autor de lo que se graba. */
  usuario: string;
}

const gateway = new ItemHttpGateway();
const PAGE_SIZE = 15;
const DEBOUNCE_MS = 250;

type Pantalla = 1 | 2;

/** Eliminar es lógico: el ítem pasa a Inactivo, y de Inactivo vuelve a Vigente. */
interface CambioEstado {
  id: number;
  codigo: string;
  /** Estado al que pasa: I (Inactivo) o V (Vigente). */
  nuevo: "I" | "V";
}
/** Teclas que el navegador usaría para recargar o abrir su ayuda. */
const TECLAS_DEL_NAVEGADOR = ["F1", "F5"];

const headerSpan = { fontWeight: "bold", color: "var(--pos-fg)" } as const;
const aviso = { color: "#e0c341", margin: "0 0 6px" } as const;
const alerta = { color: "var(--pos-fg-highlight)" } as const;

const mensaje = (e: unknown) => (e instanceof Error ? e.message : String(e));

/** Campos que se pueden cambiar en la pantalla visible, en su orden. */
const editables = (root: HTMLElement | null) =>
  Array.from(root?.querySelectorAll<HTMLInputElement>("input[data-campo]") ?? []);

export function ItemMaintenancePage({ onBack, usuario }: ItemMaintenancePageProps) {
  const [result, setResult] = React.useState<ItemSearchResult | null>(null);
  const [loadedKey, setLoadedKey] = React.useState("");
  const [loadError, setLoadError] = React.useState<string | null>(null);
  const [page, setPage] = React.useState(1);
  const [selectedIndex, setSelectedIndex] = React.useState(0);
  // Al subir de página con ↑ o saltar con Fin, la selección cae en la última fila.
  const pendingLast = React.useRef(false);

  const [searching, setSearching] = React.useState(false);
  const [searchQuery, setSearchQuery] = React.useState("");
  const [appliedQuery, setAppliedQuery] = React.useState("");

  // Ficha abierta: `openId` null = se está en la lista.
  const [openId, setOpenId] = React.useState<number | null>(null);
  const [detail, setDetail] = React.useState<ItemDetalle | null>(null);
  const [detailError, setDetailError] = React.useState<string | null>(null);
  const [pantalla, setPantalla] = React.useState<Pantalla>(1);
  const [note, setNote] = React.useState<string | null>(null);

  // Alta y modificación: `borrador` null = se está consultando.
  const [borrador, setBorrador] = React.useState<Borrador | null>(null);
  const [creating, setCreating] = React.useState(false);
  const [descExt, setDescExt] = React.useState(false);
  const [cambioEstado, setCambioEstado] = React.useState<CambioEstado | null>(null);
  const [confirmingDiscard, setConfirmingDiscard] = React.useState(false);
  const [saving, setSaving] = React.useState(false);
  const [saveError, setSaveError] = React.useState<string | null>(null);
  const [ayuda, setAyuda] = React.useState("");
  const [lookup, setLookup] = React.useState<{ campo: CampoMaestro; inicial: string } | null>(null);
  const lookupOrigin = React.useRef<HTMLInputElement | null>(null);
  // Tras grabar se recarga la lista y se vuelve a seleccionar ese ítem.
  const keepId = React.useRef<number | null>(null);
  const [reloadKey, setReloadKey] = React.useState(0);

  const bodyRef = React.useRef<HTMLDivElement>(null);
  const inDetail = openId !== null || creating;
  const editing = borrador !== null;
  const inicial = React.useMemo(() => (detail ? borradorDe(detail) : null), [detail]);
  const edicion: Edicion | null =
    borrador && inicial
      ? {
          inicial,
          borrador,
          alta: creating,
          escribir: (campo, valor) =>
            setBorrador((b) => (b ? { ...b, valores: { ...b.valores, [campo]: valor } } : b)),
        }
      : null;

  // El foco va al buscador mientras se busca, al primer campo modificable al
  // modificar y, si no, al cuerpo de la ventana.
  React.useEffect(() => {
    setAyuda("");
    if (searching) bodyRef.current?.querySelector("input")?.focus();
    else if (editing) (editables(bodyRef.current)[0] ?? bodyRef.current)?.focus();
    else bodyRef.current?.focus();
  }, [searching, inDetail, pantalla, editing, descExt]);

  // Debounce de la búsqueda: cada pausa de tipeo vuelve a la página 1.
  React.useEffect(() => {
    const t = setTimeout(() => {
      if (searchQuery !== appliedQuery) {
        setAppliedQuery(searchQuery);
        setPage(1);
      }
    }, DEBOUNCE_MS);
    return () => clearTimeout(t);
  }, [searchQuery, appliedQuery]);

  const requestKey = `${reloadKey}:${page}:${appliedQuery}`;
  const listRequest = React.useRef(0);
  React.useEffect(() => {
    const id = ++listRequest.current;
    setLoadError(null);
    gateway
      .search(appliedQuery, page, PAGE_SIZE)
      .then((r) => {
        if (id !== listRequest.current) return; // llegó una respuesta más nueva
        setResult(r);
        setLoadedKey(`${reloadKey}:${page}:${appliedQuery}`);
        const kept = r.items.findIndex((i) => i.id === keepId.current);
        const last = Math.max(r.items.length - 1, 0);
        setSelectedIndex(kept >= 0 ? kept : pendingLast.current ? last : 0);
        pendingLast.current = false;
        keepId.current = null;
      })
      .catch((e) => {
        if (id === listRequest.current) setLoadError(mensaje(e));
      });
  }, [appliedQuery, page, reloadKey]);

  React.useEffect(() => {
    if (openId === null) return;
    let vigente = true;
    setDetail(null);
    setDetailError(null);
    gateway
      .getById(openId)
      .then((d) => vigente && setDetail(d))
      .catch((e) => vigente && setDetailError(mensaje(e)));
    return () => {
      vigente = false;
    };
  }, [openId]);

  const items = result?.items ?? [];
  const total = result?.total ?? 0;
  const totalPages = Math.max(Math.ceil(total / PAGE_SIZE), 1);
  /** Lo que se ve corresponde a lo pedido (no a una búsqueda anterior). */
  const listaAlDia = loadedKey === requestKey;
  const selected = listaAlDia ? items[selectedIndex] : undefined;

  const openRecord = () => {
    if (!selected) return;
    setPantalla(1);
    setNote(null);
    setOpenId(selected.id);
  };

  const startSearch = () => {
    setOpenId(null);
    setNote(null);
    setSearchQuery("");
    setSearching(true);
  };

  const handleSearchKeyDown = (event: React.KeyboardEvent) => {
    if (event.key === "Enter") {
      event.preventDefault();
      setSearching(false);
      if (searchQuery !== appliedQuery) {
        setAppliedQuery(searchQuery); // aplica ya, sin esperar el debounce
        setPage(1);
      }
    } else if (event.key === "Escape") {
      event.preventDefault();
      setSearching(false);
      setSearchQuery("");
    } else if (event.key.startsWith("F")) {
      event.preventDefault();
    }
  };

  /** Al volver de la descripción extendida se recarga la ficha: el indicador puede haber cambiado. */
  const closeDescExt = (resultado: Resultado) => {
    setDescExt(false);
    if (!resultado || openId === null) return;
    setNote(resultado === "grabada" ? "Descripción extendida grabada." : "Descripción extendida eliminada.");
    gateway.getById(openId).then(setDetail, () => undefined);
  };

  /** F3 sobre un ítem (el de la ficha o el seleccionado en la lista). */
  const askEstado = (id: number, codigo: string, estado: string) => {
    if (estado === "E") {
      setNote(`El ítem ${codigo} está en estado Eliminado.`);
      return;
    }
    setNote(null);
    setCambioEstado({ id, codigo, nuevo: estado === "I" ? "V" : "I" });
  };

  const changeEstado = async () => {
    if (!cambioEstado || saving) return;
    const { id, codigo, nuevo } = cambioEstado;
    setCambioEstado(null);
    setSaving(true);
    try {
      const saved = await gateway.update(id, { estado: nuevo }, usuario);
      if (openId === id) setDetail(saved);
      keepId.current = id;
      setReloadKey((k) => k + 1);
      setNote(nuevo === "I" ? `Ítem ${codigo} eliminado (Inactivo).` : `Ítem ${codigo} reactivado (Vigente).`);
    } catch (e) {
      setSaveError(mensaje(e));
    } finally {
      setSaving(false);
    }
  };

  const startEdit = () => {
    if (!inicial) return;
    setNote(null);
    setBorrador(inicial);
  };

  const startCreate = () => {
    const nuevo = itemNuevo();
    setOpenId(null);
    setDetail(nuevo);
    setDetailError(null);
    setCreating(true);
    setPantalla(1);
    setNote(null);
    setBorrador(borradorDe(nuevo));
  };

  const stopEdit = () => {
    setBorrador(null);
    setConfirmingDiscard(false);
  };

  /** Un alta descartada no tiene ficha a la que volver: regresa a la lista. */
  const cancelEdit = () => {
    stopEdit();
    if (creating) {
      setCreating(false);
      setDetail(null);
      setNote(null);
    }
  };

  const save = async () => {
    if (!borrador || !inicial || !detail || saving) return;
    const cambios = cambiosDe(inicial, borrador);
    if (!creating && !Object.keys(cambios).length) {
      stopEdit();
      setNote("No hay cambios que guardar.");
      return;
    }
    setSaving(true);
    setNote(null);
    try {
      const saved = creating
        ? await gateway.create(borrador.valores, usuario)
        : await gateway.update(detail.id, cambios, usuario);
      setDetail(saved);
      stopEdit();
      setNote(creating ? "Ítem creado." : "Ítem grabado.");
      if (creating) {
        setCreating(false);
        setOpenId(saved.id);
        // La lista queda filtrada por el ítem nuevo, para que se vea.
        const codigo = `${saved.codItem1}-${saved.codItem2}`;
        setSearchQuery(codigo);
        setAppliedQuery(codigo);
        setPage(1);
      }
      keepId.current = saved.id;
      setReloadKey((k) => k + 1);
    } catch (e) {
      setSaveError(mensaje(e));
    } finally {
      setSaving(false);
    }
  };

  const focusNext = (from: HTMLInputElement | null) => {
    const all = editables(bodyRef.current);
    const next = from ? all[all.indexOf(from) + 1] : undefined;
    (next ?? from)?.focus();
  };

  const closeLookup = (advance: boolean) => {
    setLookup(null);
    const from = lookupOrigin.current;
    setTimeout(() => (advance ? focusNext(from) : from?.focus()), 0);
  };

  const handleEditKeyDown = (event: React.KeyboardEvent) => {
    if (confirmingDiscard) {
      event.preventDefault();
      if (event.key === "Enter") cancelEdit();
      else if (event.key === "Escape") setConfirmingDiscard(false);
      return;
    }
    if (saving) {
      event.preventDefault();
      return;
    }

    const target = event.target as HTMLInputElement;
    const { campo, clase } = target.dataset ?? {};
    const printable = event.key.length === 1 && !event.ctrlKey && !event.altKey && !event.metaKey;
    const borrar = event.key === "Delete" || event.key === "Backspace";

    if (clase === "maestro" && borrador) {
      const maestro = campo as CampoMaestro;
      if (event.key === "Enter" || event.key === "F2" || (printable && event.key !== " ")) {
        event.preventDefault();
        if (maestro === "subfamilia" && !borrador.valores.familia) {
          setNote("Elija primero la Familia.");
          return;
        }
        setNote(null);
        lookupOrigin.current = target;
        setLookup({ campo: maestro, inicial: printable ? event.key : "" });
        return;
      }
      if (borrar && MAESTROS_OPCIONALES.includes(maestro)) {
        event.preventDefault();
        setBorrador(elegir(borrador, maestro, "", { codigo: "", descripcion: "" }));
        return;
      }
    }

    if (clase === "opcion" && borrador) {
      const opcion = campo as CampoOpcion;
      const { opciones, vacio } = OPCIONES[opcion];
      const elegida = opciones.find((o) => o.tecla === event.key.toUpperCase());
      if (printable || borrar) {
        event.preventDefault();
        const valor = elegida?.valor ?? (borrar && vacio ? "" : undefined);
        if (valor !== undefined) setBorrador({ ...borrador, valores: { ...borrador.valores, [opcion]: valor } });
        return;
      }
    }

    switch (event.key) {
      case "Enter":
        event.preventDefault();
        if (campo) focusNext(target);
        return;
      case "F1":
      case "F5":
        event.preventDefault();
        void save();
        return;
      case "Escape":
      case "F9":
        event.preventDefault();
        if (inicial && borrador && Object.keys(cambiosDe(inicial, borrador)).length) setConfirmingDiscard(true);
        else cancelEdit();
        return;
      case "PageDown":
      case "PageUp":
        event.preventDefault();
        setNote(null);
        setPantalla(event.key === "PageDown" ? 2 : 1);
        return;
      case "F2":
      case "F3":
      case "F4":
      case "F6":
      case "F7":
        event.preventDefault();
        return;
    }
  };

  const handleDetailKeyDown = (event: React.KeyboardEvent) => {
    switch (event.key) {
      case "F4":
        event.preventDefault();
        startEdit();
        return;
      case "F6":
        event.preventDefault();
        startCreate();
        return;
      case "F7":
        event.preventDefault();
        if (detail) {
          setNote(null);
          setDescExt(true);
        }
        return;
      case "Escape":
        event.preventDefault();
        setOpenId(null);
        setNote(null);
        return;
      case "F9":
        event.preventDefault();
        onBack();
        return;
      case "F2":
        event.preventDefault();
        startSearch();
        return;
      case "F3":
        event.preventDefault();
        if (detail) askEstado(detail.id, `${detail.codItem1}-${detail.codItem2}`, detail.estado.codigo);
        return;
      case "PageDown":
      case "PageUp":
        event.preventDefault();
        setNote(null);
        setPantalla(event.key === "PageDown" ? 2 : 1);
        return;
    }
  };

  const handleListKeyDown = (event: React.KeyboardEvent) => {
    // El aviso de una acción anterior se va con la siguiente tecla.
    if (note) setNote(null);

    switch (event.key) {
      case "F9":
      case "Escape":
        event.preventDefault();
        onBack();
        return;
      case "F2":
        event.preventDefault();
        startSearch();
        return;
      case "F3":
        event.preventDefault();
        if (selected) askEstado(selected.id, selected.codigoItem, selected.estado.codigo);
        return;
      case "Enter":
        event.preventDefault();
        openRecord();
        return;
      case "F6":
        event.preventDefault();
        startCreate();
        return;
      case "ArrowDown":
        event.preventDefault();
        if (selectedIndex < items.length - 1) setSelectedIndex(selectedIndex + 1);
        else if (listaAlDia && page < totalPages) setPage(page + 1);
        return;
      case "ArrowUp":
        event.preventDefault();
        if (selectedIndex > 0) setSelectedIndex(selectedIndex - 1);
        else if (listaAlDia && page > 1) {
          pendingLast.current = true;
          setPage(page - 1);
        }
        return;
      case "PageDown":
        event.preventDefault();
        if (page < totalPages) setPage(page + 1);
        return;
      case "PageUp":
        event.preventDefault();
        if (page > 1) setPage(page - 1);
        return;
      case "Home":
        event.preventDefault();
        setSelectedIndex(0);
        if (page !== 1) setPage(1);
        return;
      case "End":
        event.preventDefault();
        if (page !== totalPages) {
          pendingLast.current = true;
          setPage(totalPages);
        } else setSelectedIndex(Math.max(items.length - 1, 0));
        return;
    }
  };

  const handleKeyDown = (event: React.KeyboardEvent) => {
    if (TECLAS_DEL_NAVEGADOR.includes(event.key)) event.preventDefault();
    if (cambioEstado || saving) {
      event.preventDefault();
      if (cambioEstado && event.key === "Enter") void changeEstado();
      else if (cambioEstado && event.key === "Escape") setCambioEstado(null);
      return;
    }
    if (searching) handleSearchKeyDown(event);
    else if (editing) handleEditKeyDown(event);
    else if (inDetail) handleDetailKeyDown(event);
    else handleListKeyDown(event);
  };

  if (descExt && detail) return <ItemDescExtendida item={detail} usuario={usuario} onClose={closeDescExt} />;

  return (
    <PosTerminalShell>
      <div className="pos-operational-header">
        <span style={headerSpan}>ADRIAZOLA REPUESTOS</span>
        <span style={headerSpan}>MANTENCIÓN ÍTEMS</span>
        <span style={headerSpan}>{inDetail
            ? `${creating ? "ALTA" : editing ? "MODIFICACIÓN" : "LECTURA"} · Pág. ${pantalla}/2`
            : "POS TIENDA"}</span>
      </div>
      <div
        className="pos-terminal-body"
        tabIndex={0}
        onKeyDown={handleKeyDown}
        onFocus={(e) => setAyuda((e.target as HTMLElement).dataset?.ayuda ?? "")}
        ref={bodyRef}
      >
        {cambioEstado && (
          <p style={alerta}>
            {cambioEstado.nuevo === "I"
              ? `¿Desea eliminar el ítem ${cambioEstado.codigo}? Queda Inactivo. Enter = Sí, Esc = No`
              : `El ítem ${cambioEstado.codigo} está Inactivo. ¿Desea reactivarlo (Vigente)? Enter = Sí, Esc = No`}
          </p>
        )}
        {confirmingDiscard && <p style={alerta}>¿Descartar los cambios? Enter = Sí, Esc = No</p>}
        {saving && <p style={{ margin: "0 0 6px" }}>Grabando...</p>}
        {note && <p style={aviso}>{note}</p>}

        {inDetail ? (
          <div style={{ fontSize: 13 }}>
            {!detail && !detailError && <p>Cargando ítem...</p>}
            {detailError && <p style={alerta}>{detailError}</p>}
            {detail && (
              <EdicionContext.Provider value={edicion}>
                {pantalla === 1 ? <FichaComercial item={detail} /> : <FichaFisica item={detail} />}
              </EdicionContext.Provider>
            )}
            {editing && <div style={{ marginTop: 6, minHeight: 18, color: "#e0c341" }}>{ayuda}</div>}
          </div>
        ) : (
          <>
            {searching && (
              <PosField
                label="Buscar (código ítem / empresa / descripción)"
                labelWidth={340}
                value={searchQuery}
                onChange={setSearchQuery}
              />
            )}

            {loadError && <p style={alerta}>Error consultando /items: {loadError}</p>}
            {!loadError && result === null && <p>Cargando ítems...</p>}
            {!loadError && result !== null && !listaAlDia && <p>Buscando...</p>}
            {!loadError && listaAlDia && items.length === 0 && (
              <p>{appliedQuery ? `Sin resultados para "${appliedQuery}".` : "No hay ítems registrados."}</p>
            )}

            {!loadError && items.length > 0 && (
              <>
                <table style={{ borderCollapse: "collapse", width: "100%", fontSize: 13 }}>
                  <thead>
                    <tr>
                      {["Cód. Ítem", "Cód. Empresa", "Descripción", "Proveed.", "Estado"].map((h) => (
                        <th key={h} style={{ textAlign: "left", padding: "2px 10px 6px 0" }}>
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {items.map((item, i) => {
                      const isSelected = i === selectedIndex;
                      const cell = {
                        padding: "2px 10px 2px 0",
                        whiteSpace: "pre",
                        background: isSelected ? "var(--pos-selection-bg)" : "transparent",
                        color: isSelected ? "var(--pos-fg-highlight)" : "var(--pos-fg)",
                      } as const;
                      return (
                        <tr key={item.id}>
                          <td style={cell}>
                            {isSelected ? "» " : "  "}
                            {item.codigoItem}
                          </td>
                          <td style={cell}>{item.codEmpresa}</td>
                          <td style={cell}>{item.descripcion}</td>
                          <td style={cell}>{item.proveedor}</td>
                          <td style={cell}>{item.estado.descripcion || item.estado.codigo}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
                <div style={{ marginTop: 8, color: "var(--pos-fg-dim)" }}>
                  Página {page} de {totalPages} — {total} registro{total === 1 ? "" : "s"}
                </div>
              </>
            )}
          </>
        )}
      </div>
      <PosFunctionKeyBar
        keys={
          searching
            ? [
                { key: "Enter", label: "Confirmar" },
                { key: "Esc", label: "Cancelar" },
              ]
            : editing
              ? [
                  { key: "Enter", label: "Siguiente / Lista" },
                  { key: "Tab", label: "Campo" },
                  { key: "AvPág/RePág", label: pantalla === 1 ? "Atributos físicos" : "Datos comerciales" },
                  { key: "F5", label: "Guardar" },
                  { key: "Esc", label: "Cancelar" },
                ]
              : inDetail
              ? [
                  { key: "AvPág/RePág", label: pantalla === 1 ? "Atributos físicos" : "Datos comerciales" },
                  { key: "Tab", label: "Campo" },
                  { key: "F2", label: "Buscar" },
                  { key: "F3", label: "Eliminar" },
                  { key: "F4", label: "Modificar" },
                  { key: "F6", label: "Nuevo" },
                  { key: "F7", label: "Desc. Extendida" },
                  { key: "F9", label: "Volver" },
                  { key: "Esc", label: "Lista" },
                ]
              : [
                  { key: "↑↓", label: "Mover selección" },
                  { key: "AvPág/RePág", label: "Página" },
                  { key: "Inicio/Fin", label: "Primero/Último" },
                  { key: "F2", label: "Buscar" },
                  { key: "Enter", label: "Consultar" },
                  { key: "F6", label: "Nuevo" },
                  { key: "F3", label: "Eliminar" },
                  { key: "F9", label: "Volver" },
                ]
        }
      />
      {borrador && lookup && (
        <PosLookupPopup
          title={MAESTROS[lookup.campo].titulo}
          subtitle={
            lookup.campo === "subfamilia"
              ? `Familia: ${borrador.maestros.familia.codigo} ${borrador.maestros.familia.descripcion}`
              : undefined
          }
          currentId={borrador.valores[lookup.campo]}
          initialQuery={lookup.inicial}
          fetchPage={(q, pg, size) => buscarEnMaestro(lookup.campo, q, pg, size, borrador.valores.familia)}
          onSelect={(row: LookupRow) => {
            const mostrar = { codigo: row.code ?? row.id, descripcion: row.name };
            setBorrador((b) => (b ? elegir(b, lookup.campo, row.id, mostrar) : b));
            closeLookup(true);
          }}
          onClose={() => closeLookup(false)}
        />
      )}
      {saveError && (
        <PosErrorPopup
          title={creating ? "No se pudo crear el ítem" : "No se pudo grabar el ítem"}
          message={saveError}
          onClose={() => setSaveError(null)}
        />
      )}
    </PosTerminalShell>
  );
}
