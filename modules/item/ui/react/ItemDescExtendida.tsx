import * as React from "react";
import { PosTerminalShell } from "../../../../shared/ui/pos-terminal/PosTerminalShell";
import { PosFunctionKeyBar } from "../../../../shared/ui/pos-terminal/PosFunctionKeyBar";
import { PosErrorPopup } from "../../../../shared/ui/pos-terminal/PosErrorPopup";
import { ItemDetalle, ItemHttpGateway } from "../../infrastructure/ItemHttpGateway";

/**
 * Mantención de Descripción Extendida (SAAD238): las líneas de texto libre de un
 * ítem, hasta un máximo que entrega el servidor (20 si no se parametriza).
 *
 * ↑↓ cambian de línea y Enter pasa a la siguiente (al final agrega una). F4 inserta
 * una línea, F3 borra la actual, F2 borra toda la descripción y F5 (o F1) graba.
 * Se ven 16 líneas a la vez.
 */
export interface ItemDescExtendidaProps {
  item: ItemDetalle;
  usuario: string;
  /** `grabada` o `eliminada` si cambió el texto; null si no. */
  onClose: (resultado: Resultado) => void;
}

export type Resultado = "grabada" | "eliminada" | null;

const gateway = new ItemHttpGateway();
const VISIBLES = 16;
/** Ancho de la pantalla legacy (≈76 caracteres por línea). */
const ANCHO_LINEA = 76;
const TECLAS_DEL_NAVEGADOR = ["F1", "F5"];

const headerSpan = { fontWeight: "bold", color: "var(--pos-fg)" } as const;
const aviso = { color: "#e0c341", margin: "0 0 6px" } as const;
const alerta = { color: "var(--pos-fg-highlight)", margin: "0 0 6px" } as const;

type Confirmacion = "descartar" | "eliminar-todo" | "eliminar-linea";
const PREGUNTAS: Record<Confirmacion, string> = {
  descartar: "¿Descartar los cambios? Enter = Sí, Esc = No",
  "eliminar-todo": "¿Desea eliminar Registro? Enter = Sí, Esc = No",
  "eliminar-linea": "¿Desea eliminar línea? Enter = Sí, Esc = No",
};

const mensaje = (e: unknown) => (e instanceof Error ? e.message : String(e));

/** Lo que se grabaría: sin espacios al final ni líneas vacías al final. */
const aGrabar = (lineas: string[]) => {
  const r = lineas.map((l) => l.trimEnd());
  while (r.length && r[r.length - 1] === "") r.pop();
  return r;
};

export function ItemDescExtendida({ item, usuario, onClose }: ItemDescExtendidaProps) {
  const [cargado, setCargado] = React.useState<string[] | null>(null);
  const [maxLineas, setMaxLineas] = React.useState(20);
  const [lineas, setLineas] = React.useState<string[]>([""]);
  const [actual, setActual] = React.useState(0);
  const [loadError, setLoadError] = React.useState<string | null>(null);
  const [confirmando, setConfirmando] = React.useState<Confirmacion | null>(null);
  const [saving, setSaving] = React.useState(false);
  const [saveError, setSaveError] = React.useState<string | null>(null);
  const [note, setNote] = React.useState<string | null>(null);

  const bodyRef = React.useRef<HTMLDivElement>(null);
  const inputs = React.useRef<Record<number, HTMLInputElement | null>>({});

  React.useEffect(() => {
    let vigente = true;
    gateway
      .getDescExtendida(item.id)
      .then((d) => {
        if (!vigente) return;
        setCargado(d.lineas);
        setMaxLineas(d.maxLineas);
        setLineas(d.lineas.length ? d.lineas : [""]);
      })
      .catch((e) => vigente && setLoadError(mensaje(e)));
    return () => {
      vigente = false;
    };
  }, [item.id]);

  const listo = cargado !== null;
  const hayCambios = listo && JSON.stringify(aGrabar(lineas)) !== JSON.stringify(cargado);

  /** Pide llevar el foco a esa línea; se aplica cuando ya está dibujada. */
  const [foco, setFoco] = React.useState<{ indice: number } | null>(null);
  const ir = (indice: number) => {
    setActual(indice);
    setFoco({ indice });
  };
  React.useEffect(() => {
    if (foco) inputs.current[foco.indice]?.focus();
  }, [foco]);

  React.useEffect(() => {
    if (listo) ir(0);
    else bodyRef.current?.focus();
    // Sólo al terminar de cargar.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [listo]);

  const escribir = (indice: number, valor: string) =>
    setLineas((ls) => ls.map((l, i) => (i === indice ? valor : l)));

  const grabar = async (nuevas: string[]) => {
    setSaving(true);
    setNote(null);
    try {
      await gateway.saveDescExtendida(item.id, nuevas, usuario);
      onClose(nuevas.length ? "grabada" : "eliminada");
    } catch (e) {
      setSaveError(mensaje(e));
      setSaving(false);
    }
  };

  const insertar = () => {
    if (lineas.length >= maxLineas) {
      setNote(`Se alcanzó el máximo de ${maxLineas} líneas.`);
      return;
    }
    setNote(null);
    setLineas((ls) => [...ls.slice(0, actual), "", ...ls.slice(actual)]);
    ir(actual);
  };

  const siguiente = () => {
    if (actual < lineas.length - 1) return ir(actual + 1);
    if (lineas.length >= maxLineas) {
      setNote(`Se alcanzó el máximo de ${maxLineas} líneas.`);
      return;
    }
    setNote(null);
    setLineas((ls) => [...ls, ""]);
    ir(actual + 1);
  };

  const confirmar = () => {
    const que = confirmando;
    setConfirmando(null);
    if (que === "descartar") onClose(null);
    else if (que === "eliminar-todo") void grabar([]);
    else if (que === "eliminar-linea") {
      const resto = lineas.filter((_, i) => i !== actual);
      setLineas(resto.length ? resto : [""]);
      ir(Math.min(actual, Math.max(resto.length - 1, 0)));
    }
  };

  const cancelar = () => {
    if (hayCambios) setConfirmando("descartar");
    else onClose(null);
  };

  const handleKeyDown = (event: React.KeyboardEvent) => {
    if (TECLAS_DEL_NAVEGADOR.includes(event.key)) event.preventDefault();
    if (saving || !listo) {
      if (event.key === "Escape" || event.key === "F9") {
        event.preventDefault();
        if (!saving) onClose(null);
      }
      return;
    }
    if (confirmando) {
      event.preventDefault();
      if (event.key === "Enter") confirmar();
      else if (event.key === "Escape") setConfirmando(null);
      return;
    }

    switch (event.key) {
      case "Enter":
        event.preventDefault();
        siguiente();
        return;
      case "ArrowDown":
        event.preventDefault();
        if (actual < lineas.length - 1) ir(actual + 1);
        return;
      case "ArrowUp":
        event.preventDefault();
        if (actual > 0) ir(actual - 1);
        return;
      case "F1":
      case "F5":
        event.preventDefault();
        if (!hayCambios) setNote("No hay cambios que guardar.");
        else void grabar(aGrabar(lineas));
        return;
      case "F2":
        event.preventDefault();
        if (!cargado || !cargado.length) setNote("El ítem no tiene descripción extendida.");
        else setConfirmando("eliminar-todo");
        return;
      case "F3":
        event.preventDefault();
        setConfirmando("eliminar-linea");
        return;
      case "F4":
        event.preventDefault();
        insertar();
        return;
      case "Escape":
      case "F9":
        event.preventDefault();
        cancelar();
        return;
      case "F6":
      case "F7":
        event.preventDefault();
        return;
    }
  };

  // Ventana de 16 líneas que acompaña a la línea actual.
  const desde = Math.min(Math.max(actual - (VISIBLES - 1), 0), Math.max(lineas.length - VISIBLES, 0));
  const visibles = lineas.slice(desde, desde + VISIBLES);

  return (
    <PosTerminalShell>
      <div className="pos-operational-header">
        <span style={headerSpan}>ADRIAZOLA REPUESTOS</span>
        <span style={headerSpan}>MANTENCIÓN DESCRIPCIÓN EXTENDIDA</span>
        <span style={headerSpan}>
          Línea {actual + 1} · Máx. {maxLineas}
        </span>
      </div>
      <div className="pos-terminal-body" tabIndex={0} onKeyDown={handleKeyDown} ref={bodyRef}>
        {confirmando && <p style={alerta}>{PREGUNTAS[confirmando]}</p>}
        {saving && <p style={{ margin: "0 0 6px" }}>Grabando...</p>}
        {note && <p style={aviso}>{note}</p>}

        <div style={{ fontSize: 13 }}>
          <div style={{ display: "flex", gap: 8, marginBottom: 8, whiteSpace: "nowrap" }}>
            <span>Código Empresa</span>
            <span style={{ color: "var(--pos-fg-highlight)" }}>{item.codEmpresa}</span>
            <span style={{ color: "var(--pos-fg-dim)", overflow: "hidden", textOverflow: "ellipsis" }}>
              {item.descripcion}
            </span>
          </div>
          {loadError && <p style={alerta}>{loadError}</p>}
          {!listo && !loadError && <p>Cargando descripción extendida...</p>}
          {listo &&
            visibles.map((linea, k) => {
              const indice = desde + k;
              return (
                <div key={indice} style={{ display: "flex", gap: 8, marginBottom: 2 }}>
                  <span style={{ width: "2ch", color: "var(--pos-fg-dim)", textAlign: "right" }}>{indice + 1}</span>
                  <input
                    ref={(el) => {
                      inputs.current[indice] = el;
                    }}
                    aria-label={`Línea ${indice + 1}`}
                    value={linea}
                    maxLength={ANCHO_LINEA}
                    onFocus={() => setActual(indice)}
                    onChange={(e) => escribir(indice, e.target.value)}
                    style={{
                      background: "var(--pos-bg)",
                      color: "var(--pos-fg)",
                      border: `1px solid ${indice === actual ? "var(--pos-fg)" : "var(--pos-fg-dim)"}`,
                      fontFamily: "var(--pos-font)",
                      fontSize: "inherit",
                      padding: "1px 4px",
                      width: `calc(${ANCHO_LINEA}ch + 10px)`,
                      maxWidth: "100%",
                    }}
                  />
                </div>
              );
            })}
        </div>
      </div>
      <PosFunctionKeyBar
        keys={[
          { key: "Enter", label: "Siguiente línea" },
          { key: "↑↓", label: "Línea" },
          { key: "F5", label: "Guardar" },
          { key: "F2", label: "Elimina todo" },
          { key: "F3", label: "Elimina línea" },
          { key: "F4", label: "Inserta línea" },
          { key: "Esc", label: "Cancelar" },
        ]}
      />
      {saveError && (
        <PosErrorPopup
          title="No se pudo grabar la descripción extendida"
          message={saveError}
          onClose={() => setSaveError(null)}
        />
      )}
    </PosTerminalShell>
  );
}
