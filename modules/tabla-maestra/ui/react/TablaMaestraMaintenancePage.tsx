import * as React from "react";
import { PosTerminalShell } from "../../../../shared/ui/pos-terminal/PosTerminalShell";
import { PosFunctionKeyBar, PosFunctionKey } from "../../../../shared/ui/pos-terminal/PosFunctionKeyBar";
import { PosField } from "../../../../shared/ui/pos-terminal/PosField";
import { usePosFocus } from "../../../../shared/ui/pos-terminal/usePosFocus";
import { PosErrorPopup } from "../../../../shared/ui/pos-terminal/PosErrorPopup";
import { PosLookupPopup } from "../../../../shared/ui/pos-terminal/PosLookupPopup";
import { Registro, TablaMaestraHttpGateway, TablaMaestraSearchResult } from "../../infrastructure/TablaMaestraHttpGateway";

/**
 * Mantenedor genérico de tablas de código + descripción y sus variantes
 * (docs/mantenedores_items.md). La pantalla se dibuja con la definición que
 * entrega el servidor para `tipo`.
 * Lista: ↑↓, AvPág/RePág, Inicio/Fin, F2 busca, F3 nuevo, Enter consulta,
 * F4 editar, F5 imprimir (pendiente), F6 eliminar, Esc/F9 volver.
 * Consulta: F4 editar, F5 imprimir (pendiente), F6 eliminar, Esc/F9 vuelve a la lista.
 * F6 pide confirmación en la pantalla (Enter = Sí, Esc = No).
 * Alta y mantención: Enter avanza (en el último campo graba), F5 graba,
 * Esc/F9 cancela. El código lo digita el usuario en el alta y no se cambia.
 * Sub-familias y sub-grupos: al entrar se elige el padre en un pop-up (F8 lo
 * cambia) y la pantalla trabaja sólo con sus hijos.
 */
export interface TablaMaestraMaintenancePageProps {
  /** Identificador de la tabla en la API (/tablas/:tipo). */
  tipo: string;
  onBack: () => void;
}

type Mode = "list" | "view" | "create" | "edit";

const PAGE_SIZE = 15;
const DEBOUNCE_MS = 250;
const LABEL_WIDTH = 230;
const PRINT_PENDING = "Impresión pendiente de implementar.";
const headerSpan = { fontWeight: "bold", color: "var(--pos-fg)" } as const;
const EMPTY: Registro = { codigo: "", valores: {} };
const STATUS: Record<Mode, string> = { list: "CONSULTA", view: "LECTURA", create: "ALTA / CREACIÓN", edit: "MANTENCIÓN" };

export function TablaMaestraMaintenancePage({ tipo, onBack }: TablaMaestraMaintenancePageProps) {
  const gateway = React.useMemo(() => new TablaMaestraHttpGateway(tipo), [tipo]);

  const [result, setResult] = React.useState<TablaMaestraSearchResult | null>(null);
  const [loadError, setLoadError] = React.useState<string | null>(null);
  const [page, setPage] = React.useState(1);
  const [selectedIndex, setSelectedIndex] = React.useState(0);
  // Fila a marcar cuando llegue la próxima carga.
  const pendingSelect = React.useRef<number | "last" | null>(null);
  // Tras grabar se recarga la lista y se vuelve a seleccionar ese código.
  const keepCode = React.useRef<string | null>(null);
  const [reloadKey, setReloadKey] = React.useState(0);
  // Consulta a la que corresponde la lista que está en pantalla.
  const [loadedKey, setLoadedKey] = React.useState("");

  // Padre elegido (sólo en los mantenedores de hijos).
  const [padre, setPadre] = React.useState<{ codigo: string; nombre: string } | null>(null);
  const [changingParent, setChangingParent] = React.useState(false);

  const [searching, setSearching] = React.useState(false);
  const [searchQuery, setSearchQuery] = React.useState("");
  const [appliedQuery, setAppliedQuery] = React.useState("");

  const [mode, setMode] = React.useState<Mode>("list");
  const [draft, setDraft] = React.useState<Registro>(EMPTY);
  const original = React.useRef<Registro>(EMPTY);
  const [saving, setSaving] = React.useState(false);
  const [confirmingDiscard, setConfirmingDiscard] = React.useState(false);
  // Registro por eliminar, a la espera de confirmación.
  const [deleteTarget, setDeleteTarget] = React.useState<Registro | null>(null);
  const [deleting, setDeleting] = React.useState(false);
  const [note, setNote] = React.useState<string | null>(null);
  const [formError, setFormError] = React.useState<{ title: string; message: string } | null>(null);
  const formRef = React.useRef<HTMLDivElement>(null);

  const definicion = result?.definicion;
  const jerarquia = definicion?.jerarquia;
  const isChild = jerarquia?.esHijo ?? false;
  const choosingParent = isChild && (!padre || changingParent);
  const parentCode = padre?.codigo ?? "";
  const parentType = jerarquia?.tipoPadre;
  const parentGateway = React.useMemo(
    () => (parentType ? new TablaMaestraHttpGateway(parentType) : null),
    [parentType]
  );

  // Clave fija: los campos del formulario se enfocan con autoFocus al montarse.
  const bodyRef = usePosFocus<HTMLDivElement>("list");
  // En lista (sin buscar) y en consulta el teclado es del cuerpo. Se enfoca en el
  // mismo render: así no se pierde una tecla pulsada justo después de cerrar.
  React.useLayoutEffect(() => {
    if (!choosingParent && (mode === "view" || (mode === "list" && !searching))) bodyRef.current?.focus();
  }, [mode, searching, choosingParent, bodyRef]);

  // Debounce de la búsqueda: cada pausa de tipeo vuelve a la página 1.
  React.useEffect(() => {
    const t = setTimeout(() => {
      setAppliedQuery((prev) => {
        if (prev !== searchQuery) setPage(1);
        return searchQuery;
      });
    }, DEBOUNCE_MS);
    return () => clearTimeout(t);
  }, [searchQuery]);

  const requestKey = JSON.stringify([searchQuery, appliedQuery, page, reloadKey, parentCode]);

  React.useEffect(() => {
    let cancelled = false;
    setLoadError(null);
    gateway
      .search(appliedQuery, page, PAGE_SIZE, parentCode)
      .then((r) => {
        if (cancelled) return;
        setResult(r);
        setLoadedKey(JSON.stringify([appliedQuery, appliedQuery, page, reloadKey, parentCode]));
        const last = Math.max(r.items.length - 1, 0);
        const keep = keepCode.current !== null ? r.items.findIndex((x) => x.codigo === keepCode.current) : -1;
        keepCode.current = null;
        const pending = pendingSelect.current;
        setSelectedIndex(keep >= 0 ? keep : pending === "last" ? last : Math.min(pending ?? 0, last));
        pendingSelect.current = null;
      })
      .catch((e) => {
        if (!cancelled) setLoadError(e instanceof Error ? e.message : String(e));
      });
    return () => {
      cancelled = true;
    };
  }, [gateway, appliedQuery, page, reloadKey, parentCode]);

  const campos = definicion?.campos ?? [];
  const items = result?.items ?? [];
  const total = result?.total ?? 0;
  const totalPages = Math.max(Math.ceil(total / PAGE_SIZE), 1);
  const editing = mode === "create" || mode === "edit";
  const dirty = JSON.stringify(draft) !== JSON.stringify(original.current);

  const openForm = (next: Mode, registro: Registro) => {
    original.current = registro;
    setDraft(registro);
    setNote(null);
    setConfirmingDiscard(false);
    setMode(next);
  };

  const backToList = () => {
    setConfirmingDiscard(false);
    setNote(null);
    setMode("list");
    setDraft(EMPTY);
  };

  /** Cancelar el alta vuelve a la lista; cancelar la mantención, a la consulta del registro. */
  const cancelEdit = () => {
    if (mode === "edit") openForm("view", original.current);
    else backToList();
  };

  const save = async () => {
    if (saving) return;
    const creating = mode === "create";
    setSaving(true);
    try {
      const saved = creating ? await gateway.create(draft) : await gateway.update(draft);
      keepCode.current = saved.codigo;
      // El registro grabado debe seguir a la vista: si el filtro ya no lo incluye, se cambia o se quita.
      const query = appliedQuery.trim().toLowerCase();
      const matches = [saved.codigo, ...Object.values(saved.valores)].some((v) => v.toLowerCase().includes(query));
      if (creating || !matches) {
        // Al crear se filtra por la descripción; si la tabla la deja vacía, por el código.
        const descriptive = campos.filter((c) => !c.entero).map((c) => saved.valores[c.nombre]).find(Boolean);
        const next = creating ? (descriptive ?? saved.codigo) : "";
        setSearchQuery(next);
        setAppliedQuery(next);
        setPage(1);
      }
      setReloadKey((k) => k + 1);
      openForm("view", saved);
      setNote(`Registro ${creating ? "creado" : "grabado"}: ${saved.codigo}.`);
    } catch (e) {
      setFormError({
        title: creating ? "No se pudo crear el registro" : "No se pudo grabar el registro",
        message: e instanceof Error ? e.message : String(e),
      });
    } finally {
      setSaving(false);
    }
  };

  /** Primer texto del registro, para nombrarlo al usuario. */
  const nombreDe = (registro: Registro) =>
    campos.filter((c) => !c.entero).map((c) => registro.valores[c.nombre]).find(Boolean) ?? "sin descripción";

  const remove = async (target: Registro) => {
    setDeleteTarget(null);
    setDeleting(true);
    try {
      await gateway.remove(target);
      if (appliedQuery && total <= 1) {
        // El filtro quedaría sin resultados: se muestra la lista completa.
        setSearchQuery("");
        setAppliedQuery("");
        setPage(1);
      } else if (items.length === 1 && page > 1) {
        pendingSelect.current = "last";
        setPage(page - 1);
      } else {
        pendingSelect.current = selectedIndex;
      }
      setReloadKey((k) => k + 1);
      backToList();
      setNote(`Registro eliminado: ${target.codigo}.`);
    } catch (e) {
      setFormError({ title: "No se pudo eliminar el registro", message: e instanceof Error ? e.message : String(e) });
    } finally {
      setDeleting(false);
    }
  };

  const handleKeyDown = (event: React.KeyboardEvent) => {
    // F5 y F6 nunca deben actuar sobre el navegador.
    if (event.key === "F5" || event.key === "F6") event.preventDefault();
    if (saving || deleting) {
      event.preventDefault();
      return;
    }

    if (deleteTarget) {
      event.preventDefault();
      // event.repeat: un Enter mantenido apretado no confirma un borrado.
      if (event.key === "Enter" && !event.repeat) void remove(deleteTarget);
      else if (event.key === "Escape" || event.key === "F9") setDeleteTarget(null);
      return;
    }

    if (editing) {
      if (confirmingDiscard) {
        event.preventDefault();
        if (event.key === "Enter") cancelEdit();
        else if (event.key === "Escape") setConfirmingDiscard(false);
        return;
      }
      const all = Array.from(formRef.current?.querySelectorAll("input:not([readonly])") ?? []) as HTMLInputElement[];
      const idx = all.indexOf(document.activeElement as HTMLInputElement);
      switch (event.key) {
        case "Enter":
          event.preventDefault();
          if (idx >= 0 && idx < all.length - 1) all[idx + 1].focus();
          else void save();
          return;
        case "F5":
          void save();
          return;
        case "F9":
        case "Escape":
          event.preventDefault();
          if (dirty) setConfirmingDiscard(true);
          else cancelEdit();
          return;
      }
      return;
    }

    // Los avisos de una acción anterior se van con la siguiente tecla.
    if (note) setNote(null);

    if (mode === "view") {
      switch (event.key) {
        case "F4":
          event.preventDefault();
          openForm("edit", draft);
          return;
        case "F5":
          setNote(PRINT_PENDING);
          return;
        case "F6":
          setDeleteTarget(draft);
          return;
        case "F9":
        case "Escape":
          event.preventDefault();
          backToList();
          return;
      }
      return;
    }

    if (searching) {
      if (event.key === "Enter") {
        event.preventDefault();
        setSearching(false);
        setAppliedQuery(searchQuery); // aplica ya, sin esperar el debounce
        setPage(1);
      } else if (event.key === "Escape") {
        event.preventDefault();
        setSearching(false);
        setSearchQuery("");
      }
      return;
    }

    // Mientras llega una búsqueda o página nueva no se abre nada: la fila marcada es de la anterior.
    const selected = loadedKey === requestKey ? items[selectedIndex] : undefined;
    switch (event.key) {
      case "F9":
      case "Escape":
        event.preventDefault();
        onBack();
        return;
      case "F2":
        event.preventDefault();
        setSearching(true);
        return;
      case "F3":
        event.preventDefault();
        // Sin la definición todavía no se sabe qué campos pedir.
        if (definicion) openForm("create", isChild ? { ...EMPTY, padre: parentCode } : EMPTY);
        return;
      case "F8":
        event.preventDefault();
        if (isChild) setChangingParent(true);
        return;
      case "Enter":
        event.preventDefault();
        if (selected) openForm("view", selected);
        return;
      case "F4":
        event.preventDefault();
        if (selected) openForm("edit", selected);
        return;
      case "F5":
        setNote(PRINT_PENDING);
        return;
      case "F6":
        if (selected) setDeleteTarget(selected);
        return;
      case "ArrowDown":
        event.preventDefault();
        if (selectedIndex < items.length - 1) setSelectedIndex(selectedIndex + 1);
        else if (page < totalPages) setPage(page + 1);
        return;
      case "ArrowUp":
        event.preventDefault();
        if (selectedIndex > 0) setSelectedIndex(selectedIndex - 1);
        else if (page > 1) {
          pendingSelect.current = "last";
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
          pendingSelect.current = "last";
          setPage(totalPages);
        } else setSelectedIndex(Math.max(items.length - 1, 0));
        return;
    }
  };

  const keys: PosFunctionKey[] = deleteTarget
    ? [
        { key: "Enter", label: "Eliminar" },
        { key: "Esc", label: "Cancelar" },
      ]
    : mode === "list"
      ? [
          { key: "↑↓", label: "Mover selección" },
          { key: "AvPág/RePág", label: "Página" },
          { key: "Enter", label: searching ? "Confirma búsqueda" : "Consultar" },
          { key: "F2", label: "Buscar" },
          { key: "F3", label: "Nuevo" },
          { key: "F4", label: "Editar" },
          { key: "F5", label: "Imprimir" },
          { key: "F6", label: "Eliminar" },
          ...(isChild ? [{ key: "F8", label: `Cambiar ${jerarquia!.nombrePadre}` }] : []),
          { key: "F9", label: "Volver" },
        ]
      : mode === "view"
        ? [
            { key: "F4", label: "Editar" },
            { key: "F5", label: "Imprimir" },
            { key: "F6", label: "Eliminar" },
            { key: "F9", label: "Volver" },
          ]
        : [
            { key: "Enter", label: "Siguiente" },
            { key: "F5", label: "Grabar" },
            { key: "Esc", label: "Cancelar" },
          ];

  return (
    <PosTerminalShell>
      <div className="pos-operational-header">
        <span style={headerSpan}>ADRIAZOLA REPUESTOS</span>
        <span style={headerSpan}>{definicion?.titulo ?? "MANTENCIÓN"}</span>
        <span style={headerSpan}>{STATUS[mode]}</span>
      </div>
      <div className="pos-terminal-body" tabIndex={0} onKeyDown={handleKeyDown} ref={bodyRef}>
        {loadError && (
          <p style={{ color: "var(--pos-fg-highlight)" }}>
            Error consultando /tablas/{tipo}: {loadError}
          </p>
        )}

        {note && <p style={{ color: "#e0c341" }}>{note}</p>}
        {deleteTarget && (
          <p style={{ color: "#e0c341", fontWeight: "bold" }}>
            ¿Eliminar definitivamente {deleteTarget.codigo} - {nombreDe(deleteTarget)}? Enter = Sí, Esc = No
          </p>
        )}
        {deleting && <p>Eliminando...</p>}

        {mode !== "list" && definicion && (
          // key: al cambiar de modo se montan de nuevo los campos y actúa autoFocus.
          <div ref={formRef} key={mode}>
            {isChild && padre && (
              <PosField
                label={jerarquia!.nombrePadre}
                labelWidth={LABEL_WIDTH}
                value={`${padre.codigo} - ${padre.nombre}`}
                onChange={() => undefined}
                readOnly
              />
            )}
            <PosField
              label={definicion.etiquetaCodigo}
              labelWidth={LABEL_WIDTH}
              value={draft.codigo}
              onChange={(v) =>
                setDraft((d) => ({ ...d, codigo: v.toUpperCase().replace(/\s/g, "").slice(0, definicion.largoCodigo) }))
              }
              readOnly={mode !== "create"}
              autoFocus={mode === "create"}
            />
            {campos.map((campo, i) => (
              <PosField
                key={campo.nombre}
                label={campo.etiqueta}
                labelWidth={LABEL_WIDTH}
                value={draft.valores[campo.nombre] ?? ""}
                onChange={(v) => {
                  const value = (campo.entero ? v.replace(/\D/g, "") : v).slice(0, campo.largo);
                  setDraft((d) => ({ ...d, valores: { ...d.valores, [campo.nombre]: value } }));
                }}
                readOnly={mode === "view"}
                autoFocus={mode === "edit" && i === 0}
              />
            ))}
            {mode === "create" && (
              <p style={{ color: "var(--pos-fg-dim)", margin: "4px 0" }}>
                El código lo digita el usuario (hasta {definicion.largoCodigo} caracter
                {definicion.largoCodigo === 1 ? "" : "es"}, no puede repetirse
                {jerarquia && ` ni entre ${jerarquia.nombrePadre} y ${jerarquia.nombreHijo}`}).
                {campos.some((c) => !c.obligatorio) &&
                  ` Opcional: ${campos.filter((c) => !c.obligatorio).map((c) => c.etiqueta).join(", ")}.`}
              </p>
            )}
            {confirmingDiscard && (
              <p style={{ color: "var(--pos-fg-highlight)" }}>¿Descartar los cambios? Enter = Sí, Esc = No</p>
            )}
            {saving && <p>Grabando...</p>}
          </div>
        )}

        {mode === "list" && (
          <>
            {isChild && padre && (
              <p style={{ margin: "0 0 12px", color: "var(--pos-fg-highlight)" }}>
                {jerarquia!.nombrePadre}: [ {padre.codigo} ] {padre.nombre}
              </p>
            )}

            {searching ? (
              <PosField label="Buscar" value={searchQuery} onChange={setSearchQuery} autoFocus />
            ) : (
              appliedQuery && <p style={{ color: "var(--pos-fg-dim)" }}>Filtro: "{appliedQuery}" (F2 para cambiarlo)</p>
            )}

            {!loadError && result === null && <p>Cargando...</p>}

            {!loadError && !choosingParent && loadedKey === requestKey && items.length === 0 && (
              <p>{appliedQuery ? `Sin resultados para "${appliedQuery}".` : "No hay registros."}</p>
            )}

            {!loadError && items.length > 0 && (
              <>
                <table style={{ borderCollapse: "collapse", width: "100%" }}>
                  <thead>
                    <tr>
                      {["Código", ...campos.map((c) => c.etiqueta)].map((h) => (
                        <th key={h} style={{ textAlign: "left", padding: "2px 12px 6px 0" }}>
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {items.map((r, i) => {
                      const isSelected = i === selectedIndex;
                      const cell = {
                        padding: "2px 12px 2px 0",
                        background: isSelected ? "var(--pos-selection-bg)" : "transparent",
                        color: isSelected ? "var(--pos-fg-highlight)" : "var(--pos-fg)",
                      };
                      return (
                        <tr key={r.codigo}>
                          <td style={{ ...cell, width: 90 }}>
                            {isSelected ? "» " : "  "}
                            {r.codigo}
                          </td>
                          {campos.map((c) => (
                            <td key={c.nombre} style={cell}>
                              {r.valores[c.nombre] || "-"}
                            </td>
                          ))}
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
      <PosFunctionKeyBar keys={keys} />
      {choosingParent && parentGateway && (
        <PosLookupPopup
          title={`Elija ${jerarquia!.nombrePadre}`}
          subtitle={`Para mantener sus registros de ${jerarquia!.nombreHijo}.`}
          currentId={parentCode || undefined}
          fetchPage={async (q, p, size) => {
            const r = await parentGateway.search(q, p, size);
            const campo = r.definicion.campos[0].nombre;
            return { items: r.items.map((x) => ({ id: x.codigo, name: x.valores[campo] })), total: r.total };
          }}
          onSelect={(row) => {
            setPadre({ codigo: row.id, nombre: row.name });
            setChangingParent(false);
            setSearchQuery("");
            setAppliedQuery("");
            setPage(1);
            setNote(null);
          }}
          // Sin un padre elegido la pantalla no tiene qué mostrar: Esc vuelve al menú.
          onClose={() => (padre ? setChangingParent(false) : onBack())}
        />
      )}
      {formError && (
        <PosErrorPopup title={formError.title} message={formError.message} onClose={() => setFormError(null)} />
      )}
    </PosTerminalShell>
  );
}
