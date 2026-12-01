import * as React from "react";
import { PosTerminalShell } from "../../../../shared/ui/pos-terminal/PosTerminalShell";
import { PosFunctionKeyBar } from "../../../../shared/ui/pos-terminal/PosFunctionKeyBar";
import { PosField } from "../../../../shared/ui/pos-terminal/PosField";
import { usePosFocus } from "../../../../shared/ui/pos-terminal/usePosFocus";
import { PosErrorPopup } from "../../../../shared/ui/pos-terminal/PosErrorPopup";
import { PosLookupPopup } from "../../../../shared/ui/pos-terminal/PosLookupPopup";
import { RegionHttpGateway } from "../../../region/infrastructure/RegionHttpGateway";
import { CiudadHttpGateway, CiudadSearchResult } from "../../infrastructure/CiudadHttpGateway";

/**
 * Administra Direcciones > Mantenedor de Ciudades (pos.ciudad).
 * Consulta (lista paginada + búsqueda por nombre, código, SAAD, región o país),
 * alta y edición.
 * Teclas: ↑↓ mueve, AvPág/RePág pagina, Inicio/Fin salta, F2 busca,
 * F3 nuevo, F4 editar, Esc/F9 vuelve. En el formulario: Enter avanza al campo
 * siguiente (en Región abre el pop-up de búsqueda; en el último graba), F5
 * graba, Esc cancela. El código lo digita el usuario en el alta y no se cambia. La región
 * sólo se puede cambiar si la ciudad no tiene comunas ni proveedores (lo
 * valida el servidor). La baja vendrá en una etapa siguiente.
 */
export interface CiudadMaintenancePageProps {
  onBack: () => void;
}

const PAGE_SIZE = 15;
const DEBOUNCE_MS = 250;
const MAX = { nombre: 100, saad: 8, saadDescripcion: 100 } as const;
const headerSpan = { fontWeight: "bold", color: "var(--pos-fg)" } as const;

interface Draft {
  /** Código que digita el usuario (sólo dígitos). */
  codigo: string;
  regionId: number | null;
  region: string;
  nombre: string;
  saad: string;
  saadDescripcion: string;
}
const EMPTY: Draft = { codigo: "", regionId: null, region: "", nombre: "", saad: "", saadDescripcion: "" };

const gateway = new CiudadHttpGateway();
const regiones = new RegionHttpGateway();

export function CiudadMaintenancePage({ onBack }: CiudadMaintenancePageProps) {
  const [result, setResult] = React.useState<CiudadSearchResult | null>(null);
  const [loadError, setLoadError] = React.useState<string | null>(null);
  const [page, setPage] = React.useState(1);
  const [selectedIndex, setSelectedIndex] = React.useState(0);
  const pendingSelect = React.useRef<"first" | "last" | null>(null);

  const [searching, setSearching] = React.useState(false);
  const [searchQuery, setSearchQuery] = React.useState("");
  const [appliedQuery, setAppliedQuery] = React.useState("");

  // Alta: formulario en la misma ventana.
  // `creating` = formulario abierto (alta o edición); `editingId` distingue la edición.
  const [creating, setCreating] = React.useState(false);
  const [editingId, setEditingId] = React.useState<number | null>(null);
  const [draft, setDraft] = React.useState<Draft>(EMPTY);
  const original = React.useRef<Draft>(EMPTY);
  // Tras editar se recarga la lista y se vuelve a seleccionar esa ciudad.
  const keepId = React.useRef<number | null>(null);
  const [saving, setSaving] = React.useState(false);
  const [confirmingDiscard, setConfirmingDiscard] = React.useState(false);
  const [lookupOpen, setLookupOpen] = React.useState(false);
  const [note, setNote] = React.useState<string | null>(null);
  const [formError, setFormError] = React.useState<{ title: string; message: string } | null>(null);
  const [reloadKey, setReloadKey] = React.useState(0);
  const formRef = React.useRef<HTMLDivElement>(null);
  const lookupOrigin = React.useRef<HTMLInputElement | null>(null);

  // Clave fija: si cambiara al abrir el formulario, usePosFocus enfocaría el cuerpo
  // y le quitaría el foco al primer campo (autoFocus sólo actúa al montarse).
  const bodyRef = usePosFocus<HTMLDivElement>("browsing");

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

  React.useEffect(() => {
    let cancelled = false;
    setLoadError(null);
    gateway
      .search(appliedQuery, page, PAGE_SIZE)
      .then((r) => {
        if (cancelled) return;
        setResult(r);
        const last = Math.max(r.items.length - 1, 0);
        const keep = keepId.current !== null ? r.items.findIndex((x) => x.id === keepId.current) : -1;
        keepId.current = null;
        setSelectedIndex(keep >= 0 ? keep : pendingSelect.current === "last" ? last : 0);
        pendingSelect.current = null;
      })
      .catch((e) => {
        if (!cancelled) setLoadError(e instanceof Error ? e.message : String(e));
      });
    return () => {
      cancelled = true;
    };
  }, [appliedQuery, page, reloadKey]);

  const items = result?.items ?? [];
  const total = result?.total ?? 0;
  const totalPages = Math.max(Math.ceil(total / PAGE_SIZE), 1);

  /** Campos enfocables del formulario. En la edición el Código es de sólo lectura y se omite. */
  const fields = (): HTMLInputElement[] => {
    const all = Array.from(formRef.current?.querySelectorAll("input") ?? []) as HTMLInputElement[];
    return editingId !== null ? all.slice(1) : all;
  };
  /** Posición del campo padre entre los enfocables: tras el Código, que en el alta es editable. */
  const parentField = editingId !== null ? 0 : 1;

  const set = <K extends keyof Draft>(key: K, value: Draft[K]) => setDraft((d) => ({ ...d, [key]: value }));

  const dirty = JSON.stringify(draft) !== JSON.stringify(original.current);

  const startEdit = () => {
    const c = items[selectedIndex];
    if (!c) return;
    const d: Draft = {
      codigo: String(c.id),
      regionId: c.regionId,
      region: c.region,
      nombre: c.nombre,
      saad: c.saad,
      saadDescripcion: c.saadDescripcion,
    };
    original.current = d;
    setDraft(d);
    setEditingId(c.id);
    setNote(null);
    setConfirmingDiscard(false);
    setCreating(true);
  };

  const startCreate = () => {
    original.current = EMPTY;
    setEditingId(null);
    setDraft(EMPTY);
    setNote(null);
    setConfirmingDiscard(false);
    setCreating(true);
  };

  const cancelCreate = () => {
    setConfirmingDiscard(false);
    setCreating(false);
    setEditingId(null);
    setDraft(EMPTY);
    setTimeout(() => bodyRef.current?.focus(), 0);
  };

  const save = async () => {
    if (saving) return;
    const editing = editingId !== null;
    const title = editing ? "No se pudo guardar la ciudad" : "No se pudo crear la ciudad";
    if (!editing && !draft.codigo) {
      setFormError({ title, message: "Código es obligatorio: digítelo (número entero, no puede repetirse)." });
      return;
    }
    if (draft.regionId === null) {
      setFormError({ title, message: "Región es obligatoria. Elíjala con Enter o F2." });
      return;
    }
    setSaving(true);
    try {
      const input = {
        nombre: draft.nombre,
        regionId: draft.regionId,
        saad: draft.saad,
        saadDescripcion: draft.saadDescripcion,
      };
      if (editing) {
        const guardada = await gateway.update(editingId, input);
        setNote(`Ciudad grabada: ${guardada.id} - ${guardada.nombre} (${guardada.region}).`);
        // Se queda en la misma página y filtro; sólo se recarga y se reselecciona.
        keepId.current = guardada.id;
      } else {
        const creada = await gateway.create({ id: Number(draft.codigo), ...input });
        setNote(`Ciudad creada: ${creada.id} - ${creada.nombre} (${creada.region}).`);
        // La nueva debe verse en la lista: se filtra por su nombre.
        setSearchQuery(creada.nombre);
        setAppliedQuery(creada.nombre);
        setPage(1);
      }
      setCreating(false);
      setEditingId(null);
      setDraft(EMPTY);
      setReloadKey((k) => k + 1);
      setTimeout(() => bodyRef.current?.focus(), 0);
    } catch (e) {
      setFormError({ title, message: e instanceof Error ? e.message : String(e) });
    } finally {
      setSaving(false);
    }
  };

  const openRegionLookup = () => {
    lookupOrigin.current = fields()[parentField] ?? null;
    setLookupOpen(true);
  };

  const closeLookup = (advance: boolean) => {
    const origin = lookupOrigin.current;
    setLookupOpen(false);
    // El foco vuelve al campo Región, o pasa al siguiente si se eligió un valor.
    setTimeout(() => {
      const all = fields();
      const i = origin ? all.indexOf(origin) : -1;
      (advance ? (all[i + 1] ?? origin) : origin)?.focus();
    }, 0);
  };

  const handleKeyDown = (event: React.KeyboardEvent) => {
    if (creating) {
      if (confirmingDiscard) {
        if (event.key === "Enter") {
          event.preventDefault();
          cancelCreate();
        } else if (event.key === "Escape") {
          event.preventDefault();
          setConfirmingDiscard(false);
        }
        return;
      }
      const all = fields();
      const idx = all.indexOf(document.activeElement as HTMLInputElement);
      switch (event.key) {
        case "Enter":
          event.preventDefault();
          if (idx === parentField) openRegionLookup();
          else if (idx >= 0 && idx < all.length - 1) all[idx + 1].focus();
          else void save();
          return;
        case "F2":
          event.preventDefault();
          if (idx === parentField) openRegionLookup();
          return;
        case "F5":
          event.preventDefault();
          void save();
          return;
        case "Escape":
          event.preventDefault();
          if (dirty) setConfirmingDiscard(true);
          else cancelCreate();
          return;
      }
      return;
    }

    if (searching) {
      if (event.key === "Enter") {
        event.preventDefault();
        setSearching(false);
        setAppliedQuery(searchQuery); // aplica ya, sin esperar el debounce
        bodyRef.current?.focus();
      } else if (event.key === "Escape") {
        event.preventDefault();
        setSearching(false);
        setSearchQuery("");
        bodyRef.current?.focus();
      }
      return;
    }

    // Los avisos de una acción anterior se van con la siguiente tecla.
    if (note) setNote(null);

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
        startCreate();
        return;
      case "F4":
        event.preventDefault();
        startEdit();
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

  return (
    <PosTerminalShell>
      <div className="pos-operational-header">
        <span style={headerSpan}>ADRIAZOLA REPUESTOS</span>
        <span style={headerSpan}>MANTENCIÓN DE CIUDADES</span>
        <span style={headerSpan}>POS TIENDA</span>
      </div>
      <div className="pos-terminal-body" tabIndex={0} onKeyDown={handleKeyDown} ref={bodyRef}>
        {loadError && <p style={{ color: "var(--pos-fg-highlight)" }}>Error consultando /ciudades: {loadError}</p>}

        {note && <p style={{ color: "#e0c341" }}>{note}</p>}

        {creating && (
          <div ref={formRef} style={{ marginBottom: 12 }}>
            <p style={{ margin: "0 0 8px", color: "var(--pos-fg-highlight)" }}>
              {editingId !== null ? "EDITAR CIUDAD" : "NUEVA CIUDAD"}
            </p>
            {editingId !== null ? (
              <PosField label="Código" value={String(editingId)} onChange={() => undefined} readOnly />
            ) : (
              <PosField
                label="Código"
                value={draft.codigo}
                onChange={(v) => set("codigo", v.replace(/\D/g, "").slice(0, 9))}
                autoFocus
              />
            )}
            <PosField
              label="Región"
              value={draft.regionId === null ? "" : `${draft.regionId} - ${draft.region}`}
              onChange={() => undefined}
              readOnly
              autoFocus={editingId !== null}
            />
            <PosField label="Nombre" value={draft.nombre} onChange={(v) => set("nombre", v.slice(0, MAX.nombre))} />
            <PosField
              label="SAAD código"
              value={draft.saad}
              onChange={(v) => set("saad", v.toUpperCase().slice(0, MAX.saad))}
            />
            <PosField
              label="SAAD descripción"
              value={draft.saadDescripcion}
              onChange={(v) => set("saadDescripcion", v.slice(0, MAX.saadDescripcion))}
            />
            <p style={{ color: "var(--pos-fg-dim)", margin: "4px 0" }}>
              El código lo digita el usuario (no puede repetirse). SAAD descripción vacía = se usa el nombre. Región: Enter o F2 para buscar.
            </p>
            {confirmingDiscard && (
              <p style={{ color: "var(--pos-fg-highlight)" }}>¿Descartar los cambios? Enter = Sí, Esc = No</p>
            )}
            {saving && <p>Grabando...</p>}
          </div>
        )}

        {searching && (
          <PosField label="Buscar (nombre/cód/región)" value={searchQuery} onChange={setSearchQuery} autoFocus />
        )}

        {!loadError && result === null && <p>Cargando ciudades...</p>}

        {!loadError && result !== null && items.length === 0 && (
          <p>{appliedQuery ? `Sin resultados para "${appliedQuery}".` : "No hay ciudades registradas."}</p>
        )}

        {!loadError && items.length > 0 && (
          <>
            <table style={{ borderCollapse: "collapse", width: "100%" }}>
              <thead>
                <tr>
                  {["Cód", "Nombre", "Región", "País", "SAAD", "Comunas", "Proveedores"].map((h) => (
                    <th key={h} style={{ textAlign: "left", padding: "2px 12px 6px 0" }}>
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {items.map((c, i) => {
                  const isSelected = i === selectedIndex;
                  const cell = {
                    padding: "2px 12px 2px 0",
                    background: isSelected ? "var(--pos-selection-bg)" : "transparent",
                    color: isSelected ? "var(--pos-fg-highlight)" : "var(--pos-fg)",
                  };
                  return (
                    <tr key={c.id}>
                      <td style={cell}>
                        {isSelected ? "» " : "  "}
                        {c.id}
                      </td>
                      <td style={cell}>{c.nombre || "-"}</td>
                      {/* Región huérfana (region_id sin registro en pos.region): se muestra el código. */}
                      <td style={cell}>{c.region || `(${c.regionId})`}</td>
                      <td style={cell}>{c.pais || "-"}</td>
                      <td style={cell}>{c.saad || "-"}</td>
                      <td style={cell}>{c.comunas}</td>
                      <td style={cell}>{c.proveedores}</td>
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
      </div>
      <PosFunctionKeyBar
        keys={[
          { key: "↑↓", label: "Mover selección" },
          { key: "AvPág/RePág", label: "Página" },
          { key: "Inicio/Fin", label: "Primero/Último" },
          ...(creating
            ? [
                { key: "Enter", label: "Siguiente / Región: buscar" },
                { key: "F5", label: "Grabar" },
                { key: "Esc", label: "Cancelar" },
              ]
            : [
                { key: "F2", label: searching ? "Enter=Confirma Esc=Cancela" : "Buscar" },
                { key: "F3", label: "Nuevo" },
                { key: "F4", label: "Editar" },
                { key: "F9", label: "Volver" },
              ]),
        ]}
      />
      {lookupOpen && (
        <PosLookupPopup
          title="Regiones"
          currentId={draft.regionId === null ? undefined : String(draft.regionId)}
          fetchPage={async (q, p, size) => {
            const r = await regiones.search(q, p, size);
            return {
              items: r.items.map((x) => ({ id: String(x.id), name: x.pais ? `${x.nombre} (${x.pais})` : x.nombre })),
              total: r.total,
            };
          }}
          onSelect={(row) => {
            setDraft((d) => ({ ...d, regionId: Number(row.id), region: row.name }));
            closeLookup(true);
          }}
          onClose={() => closeLookup(false)}
        />
      )}
      {formError && (
        <PosErrorPopup title={formError.title} message={formError.message} onClose={() => setFormError(null)} />
      )}
    </PosTerminalShell>
  );
}
