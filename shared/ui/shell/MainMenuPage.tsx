import * as React from "react";
import { PosTerminalShell } from "../pos-terminal/PosTerminalShell";
import { PosOperationalHeader } from "../pos-terminal/PosOperationalHeader";
import { PosFunctionKeyBar } from "../pos-terminal/PosFunctionKeyBar";
import { usePosFocus } from "../pos-terminal/usePosFocus";

/**
 * Formulario inicial de opciones (Parte I, sección 1A del documento de
 * arquitectura). Ventana-formulario estilo COBOL: una opción editable,
 * descripción de la opción seleccionada, contexto de sesión y teclas de
 * función. No es un menú web: se opera enteramente por teclado.
 *
 * Etapa actual: opciones EN DURO (hardcodeadas), sin wiring a los routers
 * ni casos de uso reales todavía. Sólo selecciona una capacidad y muestra su
 * destino; no contiene lógica de negocio de ningún módulo (regla 1A.2).
 */
export interface MainMenuOption {
  code: string;
  /** Identificador estable de la acción; no cambia al renumerar. */
  action: string;
  label: string;
  boundedContext: string;
  entryUseCase: string;
  /** Tabla que abre el mantenedor genérico (/tablas/:tipo). */
  tabla?: string;
  /** Si existe, la opción abre un submenú con estas opciones. */
  children?: MainMenuOption[];
}

const MAIN_MENU_OPTIONS: MainMenuOption[] = [
  {
    code: "00",
    action: "admin",
    label: "Administración del Sistema",
    boundedContext: "Administración",
    entryUseCase: "Submenú: usuarios, empleados y direcciones",
    children: [
      {
        code: "01",
        action: "users",
        label: "Consulta y mantención de usuarios",
        boundedContext: "User",
        entryUseCase:
          "UserGetAll / UserGetOneById / UserCreate / UserEdit / UserDelete",
      },
      {
        code: "02",
        action: "employees",
        label: "Consulta y mantención de empleados",
        boundedContext: "Employe",
        entryUseCase:
          "EmployeGetAll / EmployeGetOneById / EmployeCreate / EmployeEdit / EmployeDelete",
      },
      {
        code: "03",
        action: "addresses",
        label: "Administra Direcciones",
        boundedContext: "Direcciones",
        entryUseCase: "Submenú: continente, país, región, ciudad, comuna, provincia y localidad",
        children: [
          {
            code: "01",
            action: "dir-continente",
            label: "Mantenedor de Continentes",
            boundedContext: "Direcciones",
            entryUseCase: "ContinenteSearch (solo consulta)",
          },
          {
            code: "02",
            action: "dir-pais",
            label: "Mantenedor de Países",
            boundedContext: "Direcciones",
            entryUseCase: "PaisSearch (solo consulta)",
          },
          {
            code: "03",
            action: "dir-region",
            label: "Mantenedor de Regiones",
            boundedContext: "Direcciones",
            entryUseCase: "RegionSearch (solo consulta)",
          },
          {
            code: "04",
            action: "dir-ciudad",
            label: "Mantenedor de Ciudades",
            boundedContext: "Direcciones",
            entryUseCase: "CiudadSearch (solo consulta)",
          },
          {
            code: "05",
            action: "dir-comuna",
            label: "Mantenedor de Comunas",
            boundedContext: "Direcciones",
            entryUseCase: "ComunaSearch (solo consulta)",
          },
          {
            code: "06",
            action: "dir-provincia",
            label: "Mantenedor de Provincias",
            boundedContext: "Direcciones",
            entryUseCase: "ProvinciaSearch / Create / Edit",
          },
          {
            code: "07",
            action: "dir-localidad",
            label: "Mantenedor de Localidades",
            boundedContext: "Direcciones",
            entryUseCase: "LocalidadSearch / Create / Edit",
          },
        ],
      },
    ],
  },
  {
    code: "01",
    action: "masters",
    label: "Maestros Centrales",
    boundedContext: "Catálogo / Maestros",
    entryUseCase: "Submenú: proveedores, items/productos y clientes",
    children: [
      {
        code: "01",
        action: "suppliers",
        label: "Mantenedor de Proveedores",
        boundedContext: "Proveedor",
        entryUseCase: "ProveedorSearch / ProveedorGetOneById (solo consulta)",
      },
      {
        code: "02",
        action: "items",
        label: "Mantenedor de Items/Productos",
        boundedContext: "Item / Producto",
        entryUseCase: "Submenú: items y tablas de tipos y clasificaciones",
        children: [
          {
            code: "01",
            action: "item-producto",
            label: "Mantención de Items/Productos",
            boundedContext: "Item / Producto",
            entryUseCase: "ItemSearch / Create / Edit",
          },
          {
            code: "02",
            action: "item-tipo",
            label: "Mantención de Tipos de Items",
            boundedContext: "Item / Producto",
            entryUseCase: "TablaMaestraSearch / Create / Edit",
            tabla: "tipoitems",
          },
          {
            code: "03",
            action: "item-marca",
            label: "Mantención de Marcas",
            boundedContext: "Item / Producto",
            entryUseCase: "TablaMaestraSearch / Create / Edit",
            tabla: "marca",
          },
          {
            code: "04",
            action: "item-marca-producto",
            label: "Mantención Marca-Producto",
            boundedContext: "Item / Producto",
            entryUseCase: "TablaMaestraSearch / Create / Edit",
            tabla: "marca_producto",
          },
          {
            code: "05",
            action: "item-grupo",
            label: "Mantención de Grupos de Items",
            boundedContext: "Item / Producto",
            entryUseCase: "TablaMaestraSearch / Create / Edit",
            tabla: "grupo",
          },
          {
            code: "06",
            action: "item-subgrupo",
            label: "Mantención de Sub-Grupos de Items",
            boundedContext: "Item / Producto",
            entryUseCase: "TablaMaestraSearch / Create / Edit",
            tabla: "subgrupo",
          },
          {
            code: "07",
            action: "item-familia",
            label: "Mantención de Familias de Items",
            boundedContext: "Item / Producto",
            entryUseCase: "TablaMaestraSearch / Create / Edit",
            tabla: "familia",
          },
          {
            code: "08",
            action: "item-subfamilia",
            label: "Mantención de Sub-Familias de Items",
            boundedContext: "Item / Producto",
            entryUseCase: "TablaMaestraSearch / Create / Edit",
            tabla: "subfamilia",
          },
          {
            code: "09",
            action: "item-codigo-aplicacion",
            label: "Mantención de Códigos de Aplicación",
            boundedContext: "Item / Producto",
            entryUseCase: "TablaMaestraSearch / Create / Edit",
            tabla: "aplicacion",
          },
          {
            code: "10",
            action: "item-nivel-rotacion",
            label: "Mantención de Niveles de Rotación",
            boundedContext: "Item / Producto",
            entryUseCase: "TablaMaestraSearch / Create / Edit",
            tabla: "nivel_rotacion",
          },
          {
            code: "11",
            action: "item-medio-transporte",
            label: "Mantención de Medios de Transporte",
            boundedContext: "Item / Producto",
            entryUseCase: "TablaMaestraSearch / Create / Edit",
            tabla: "medio_transporte",
          },
          {
            code: "12",
            action: "item-tipo-precio",
            label: "Mantención de Tipos de Precio",
            boundedContext: "Item / Producto",
            entryUseCase: "TablaMaestraSearch / Create / Edit",
            tabla: "tipo_precio",
          },
          {
            code: "13",
            action: "item-moneda",
            label: "Mantención de Monedas",
            boundedContext: "Item / Producto",
            entryUseCase: "TablaMaestraSearch / Create / Edit",
            tabla: "moneda",
          },
          {
            code: "14",
            action: "item-ubicacion-embarque",
            label: "Mantención de Ubicaciones de Embarque",
            boundedContext: "Item / Producto",
            entryUseCase: "TablaMaestraSearch / Create / Edit",
            tabla: "ubicacion_embarque",
          },
          {
            code: "15",
            action: "item-unidad-medida",
            label: "Mantención de Unidades de Medida",
            boundedContext: "Item / Producto",
            entryUseCase: "TablaMaestraSearch / Create / Edit",
            tabla: "unidad_medida",
          },
          {
            code: "16",
            action: "item-origen",
            label: "Mantención de Orígenes",
            boundedContext: "Item / Producto",
            entryUseCase: "TablaMaestraSearch / Create / Edit",
            tabla: "origen",
          },
          {
            code: "17",
            action: "item-clasificacion-proveedor",
            label: "Mantención de Clasificación de Proveedores",
            boundedContext: "Item / Producto",
            entryUseCase: "TablaMaestraSearch / Create / Edit",
            tabla: "clasificacion_proveedor",
          },
          {
            code: "18",
            action: "item-categoria-proveedor",
            label: "Mantención de Categorías de Proveedores",
            boundedContext: "Item / Producto",
            entryUseCase: "TablaMaestraSearch / Create / Edit",
            tabla: "categoria_proveedor",
          },
        ],
      },
      {
        code: "03",
        action: "customers",
        label: "Mantenedor de Clientes",
        boundedContext: "Customer",
        entryUseCase: "Pendiente",
      },
    ],
  },
  {
    code: "02",
    action: "sales",
    label: "Registro de Venta",
    boundedContext: "Sales / SalesHeader",
    entryUseCase: "OpenSalesHeaderForm",
  },
  {
    code: "03",
    action: "sync",
    label: "Estado de sincronización",
    boundedContext: "Shared / Integration",
    entryUseCase: "GetIntegrationStatus",
  },
  {
    code: "04",
    action: "signout",
    label: "Cierre de sesión",
    boundedContext: "auth / application shell",
    entryUseCase: "SignOut / CloseOperationalSession",
  },
  {
    code: "05",
    action: "informes",
    label: "Informes",
    boundedContext: "Shared / Informes",
    entryUseCase: "InformesMenu / Estructura de tablas",
  },
];

export interface MainMenuPageProps {
  /**
   * El formulario inicial sólo selecciona una capacidad y entrega contexto
   * de sesión (regla 1A.2); no navega directamente. Quien lo monte decide
   * qué hacer con la opción confirmada (por ahora puede quedar sin usar).
   */
  onOptionConfirmed?: (option: MainMenuOption, location: MainMenuLocation) => void;
  /** Username de la sesión activa (AuthSignIn); se muestra en el encabezado. */
  user?: string;
  /**
   * Ubicación a restaurar al montar el menú (códigos de los submenús abiertos y
   * de la opción seleccionada), para volver al mismo lugar desde una pantalla.
   */
  initialLocation?: MainMenuLocation;
}

/** Dónde estaba el usuario en el menú: submenús abiertos (por código) y opción elegida. */
export interface MainMenuLocation {
  path: string[];
  selected: string;
}

function resolveLocation(loc?: MainMenuLocation): { path: MainMenuOption[]; index: number } {
  const path: MainMenuOption[] = [];
  let options = MAIN_MENU_OPTIONS;
  for (const code of loc?.path ?? []) {
    const o = options.find((x) => x.code === code);
    if (!o?.children) break;
    path.push(o);
    options = o.children;
  }
  return { path, index: Math.max(options.findIndex((x) => x.code === loc?.selected), 0) };
}

export function MainMenuPage({ onOptionConfirmed, user, initialLocation }: MainMenuPageProps) {
  const initial = React.useMemo(() => resolveLocation(initialLocation), []); // eslint-disable-line react-hooks/exhaustive-deps
  const [selectedIndex, setSelectedIndex] = React.useState(initial.index);
  const [typedCode, setTypedCode] = React.useState("");
  const [statusMessage, setStatusMessage] = React.useState<string | null>(
    null
  );

  // Pila de submenús abiertos (admite submenús dentro de submenús).
  const [path, setPath] = React.useState<MainMenuOption[]>(initial.path);
  const submenu = path.length ? path[path.length - 1] : null;
  const options = submenu?.children ?? MAIN_MENU_OPTIONS;
  const selectedOption = options[selectedIndex];
  // Un submenú largo se compacta para que la ventana quepa sin desplazarse.
  const compact = options.length > 12;
  const rowPadding = compact ? 0 : 2;
  const bodyRef = usePosFocus<HTMLDivElement>("menu");

  const selectByCode = (code: string) => {
    const index = options.findIndex((o) => o.code === code);
    if (index !== -1) {
      setSelectedIndex(index);
    }
  };

  const confirmSelection = () => {
    if (selectedOption.children) {
      setPath([...path, selectedOption]);
      setSelectedIndex(0);
      setTypedCode("");
      setStatusMessage(null);
      return;
    }
    setStatusMessage(
      `Abriendo opción ${selectedOption.code} - ${selectedOption.label}  (destino aún no implementado)`
    );
    onOptionConfirmed?.(selectedOption, { path: path.map((p) => p.code), selected: selectedOption.code });
  };

  const handleKeyDown = (event: React.KeyboardEvent) => {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setTypedCode("");
      setSelectedIndex((i) => (i + 1) % options.length);
      return;
    }

    if (event.key === "ArrowUp") {
      event.preventDefault();
      setTypedCode("");
      setSelectedIndex(
        (i) => (i - 1 + options.length) % options.length
      );
      return;
    }

    if (event.key === "Enter") {
      event.preventDefault();
      confirmSelection();
      return;
    }

    if (event.key === "Escape") {
      event.preventDefault();
      setTypedCode("");
      setStatusMessage(null);
      if (submenu) {
        // Vuelve un nivel, dejando seleccionada la opción de la que se salió.
        const parentOptions = path.length > 1 ? path[path.length - 2].children! : MAIN_MENU_OPTIONS;
        setSelectedIndex(parentOptions.indexOf(submenu));
        setPath(path.slice(0, -1));
      }
      return;
    }

    if (/^[0-9]$/.test(event.key)) {
      event.preventDefault();
      const next = (typedCode + event.key).slice(-2);
      setTypedCode(next);
      if (next.length === 2) {
        selectByCode(next);
      }
      return;
    }
  };

  return (
    <PosTerminalShell>
      <PosOperationalHeader user={user} />
      <div
        className="pos-terminal-body"
        tabIndex={0}
        onKeyDown={handleKeyDown}
        ref={bodyRef}
      >
        <p style={{ margin: compact ? "0 0 8px" : "0 0 16px" }}>
          {submenu
            ? `POS - ${submenu.code} ${submenu.label.toUpperCase()}`
            : "POS - FORMULARIO INICIAL DE OPCIONES"}
        </p>

        <table style={{ borderCollapse: "collapse", width: "100%" }}>
          <tbody>
            {options.map((option, index) => {
              const isSelected = index === selectedIndex;
              return (
                <tr key={option.code}>
                  <td style={{ padding: `${rowPadding}px 12px ${rowPadding}px 0`, width: 40, whiteSpace: "nowrap" }}>
                    {isSelected ? "»" : " "} {option.code}
                  </td>
                  <td
                    style={{
                      padding: `${rowPadding}px 0`,
                      background: isSelected ? "var(--pos-selection-bg)" : "transparent",
                      color: isSelected ? "var(--pos-fg-highlight)" : "var(--pos-fg)",
                    }}
                  >
                    {option.label}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>

        <div style={{ marginTop: compact ? 8 : 24 }}>
          <div>
            Opción: <span style={{ color: "var(--pos-fg-highlight)" }}>{typedCode || selectedOption.code}</span>
            <span style={{ opacity: 0.6 }}>_</span>
          </div>
          <div style={{ marginTop: 4 }}>
            Descripción: {selectedOption.label} ({selectedOption.boundedContext})
          </div>
        </div>

        {statusMessage && (
          <div style={{ marginTop: 16, color: "var(--pos-fg-highlight)" }}>
            {statusMessage}
          </div>
        )}
      </div>
      <PosFunctionKeyBar
        keys={[
          { key: "↑↓", label: "Mover selección" },
          { key: "0-9", label: "Ir a opción" },
          { key: "Enter", label: "Seleccionar" },
          { key: "Esc", label: submenu ? "Volver" : "Cancelar" },
        ]}
      />
    </PosTerminalShell>
  );
}
