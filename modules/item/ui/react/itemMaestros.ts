import { LookupPage } from "../../../../shared/ui/pos-terminal/PosLookupPopup";
import { ProveedorHttpGateway } from "../../../proveedor/infrastructure/ProveedorHttpGateway";
import { TablaMaestraHttpGateway } from "../../../tabla-maestra/infrastructure/TablaMaestraHttpGateway";
import { CampoMaestro } from "./itemBorrador";

/** De dónde salen las listas de la ficha: las APIs de cada maestro. */
export const MAESTROS: Record<CampoMaestro, { titulo: string; tabla?: string }> = {
  proveedorId: { titulo: "Proveedores" },
  origen: { titulo: "Orígenes", tabla: "origen" },
  aplicacion: { titulo: "Códigos de Aplicación", tabla: "aplicacion" },
  tipoItem: { titulo: "Tipos de Ítem", tabla: "tipoitems" },
  familia: { titulo: "Familias", tabla: "familia" },
  subfamilia: { titulo: "Sub-Familias", tabla: "subfamilia" },
};

const proveedores = new ProveedorHttpGateway();

/** `familia` filtra las sub-familias. */
export async function buscarEnMaestro(
  campo: CampoMaestro,
  q: string,
  page: number,
  size: number,
  familia: string
): Promise<LookupPage> {
  const { tabla } = MAESTROS[campo];
  if (!tabla) {
    const r = await proveedores.search(q, page, size);
    return {
      total: r.total,
      // La clave es el id; en pantalla se muestra el código del proveedor.
      items: r.items.map((p) => ({
        id: String(p.id),
        code: p.abrev,
        name: p.inactivo ? `${p.nombre} (INACTIVO)` : p.nombre,
      })),
    };
  }
  const padre = campo === "subfamilia" ? familia : "";
  const r = await new TablaMaestraHttpGateway(tabla).search(q, page, size, padre);
  return {
    total: r.total,
    items: r.items.map((i) => ({ id: i.codigo, name: i.valores.descripcion ?? "" })),
  };
}
