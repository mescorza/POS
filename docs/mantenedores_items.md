# mantenedores_items — Especificación de tablas de tipos y clasificaciones

| | |
|---|---|
| **Spec** | `mantenedores_items` (deriva de `ESP_BAS_001_v002.docx`, pantallas legacy SAADnnn) |
| **Menú** | `01 Maestros Centrales` → `02 Mantenedor de Items/Productos` |
| **Esquema** | `pos` (único) |
| **Estado** | v0.7 — etapas 1 a 4 construidas (17 mantenedores: consulta, alta, edición y eliminación). Pendiente: Imprimir |

---

## 0. Decisiones tomadas (v0.2) — mandan sobre el resto del documento

1. **No se modifica ninguna tabla.** La aplicación se adapta a las tablas tal como están. Si una pantalla legacy o el documento no calzan con la tabla, manda la tabla.
2. **Monedas usa `pos.moneda`**, como indica el documento. Sus registros se ingresan desde su mantenedor.
3. **Imprimir queda visible** en las pantallas; su funcionalidad se implementa después.
4. **Marcas es `pos.marca`** (opción `03`; reemplaza la decisión anterior de usar `pos.indice_marca`, que queda sin mantenedor).

## 1. Alcance

17 mantenedores de tablas de código + descripción, sobre 15 tablas. **Todos** cuelgan del submenú `02`, incluidos los dos de proveedores.

**Fuera de alcance:** la mantención del ítem/producto (opción `01`), la impresión (§0 #3) y la asignación de estos códigos a proveedores o ítems.

## 2. Menú

Las opciones `02`–`18` están construidas; las `10`–`18` se agregaron al menú (numeración confirmada). La columna "Filas hoy" es al 2026-11-30.

| Opción | Pantalla | Legacy | Tabla | Filas hoy |
|---|---|---|---|---|
| 02 | Tipos de Ítems | SAAD901 | `pos.tipoitems` | 11 |
| 03 | Marcas | SAAD299 | `pos.marca` | 9 |
| 04 | Códigos Marca-Producto | SAAD265 | `pos.marca_producto` | 0 |
| 05 | Grupos de Ítems | SAAD060 | `pos.grupo` (padre nulo) | 0 |
| 06 | Sub-Grupos de Ítems | SAAD060 | `pos.grupo` (con padre) | 0 |
| 07 | Familias | SAAD924 | `pos.familia` (padre nulo) | 0 |
| 08 | Sub-Familias | SAAD925 | `pos.familia` (con padre) | 0 |
| 09 | Códigos de Aplicación | SAAD139 | `pos.aplicacion` | 0 |
| 10 | Niveles de Rotación | SAAD902 | `pos.nivel_rotacion` | 0 |
| 11 | Medios de Transporte | SAAD411 | `pos.medio_transporte` | 0 |
| 12 | Tipos de Precio | SAAD413 | `pos.tipo_precio` | 0 |
| 13 | Monedas | SAAD023 | `pos.moneda` | 0 |
| 14 | Ubicaciones de Embarque | SAAD937 | `pos.ubicacion_embarque` | 0 |
| 15 | Unidades de Medida | SAAD927 | `pos.unidad_medida` | 0 |
| 16 | Orígenes | SAAD199 | `pos.origen` | 0 |
| 17 | Clasificación de Proveedores | SAAD794 | `pos.clasificacion_proveedor` | 0 |
| 18 | Categorías de Proveedores | SAAD294 | `pos.categoria_proveedor` | 0 |

Las 15 tablas ya existen en la base (verificado el 2026-11-30, solo lectura).

## 3. Datos por tabla (según la base)

| Tabla | Clave (código) | Largo máx. | Otros campos en pantalla |
|---|---|---|---|
| `tipoitems` | `tipoitems_id` | 1 | Nombre → `descripcion` (100) |
| `marca` | `marca_id` | 2 | Descripción → `descripcion` (100) |
| `marca_producto` | `marcap_id` ("1er carácter del producto") | 2 | Nombre de la marca → `nombre` (100) |
| `grupo` | `grupo_id` | 3 | Descripción → `descripcion` (100); `grupo_padre_id` (3), no visible |
| `familia` | `familia_id` | 3 | Descripción → `descripcion` (100); `familia_padre_id` (3), no visible |
| `aplicacion` | `aplicacion_id` | 3 | Descripción → `descripcion` (100) |
| `nivel_rotacion` | `nivelr_id` | 3 | Días Stock Mínimo → `dias_stock_minimo` (entero); `descripcion` (100) |
| `medio_transporte` | `mediot_id` | 3 | Descripción → `descripcion` (100) |
| `tipo_precio` | `tipopre_id` | 1 | Descripción → `descripcion` (100) |
| `moneda` | `moneda_id` | 1 | Nombre → `nombre` (100); Abreviatura → `abreviatura` (3) |
| `ubicacion_embarque` | `ubicacionemb_id` | 1 | Descripción → `descripcion` (100) |
| `unidad_medida` | `unidadmed_id` | 1 | Descripción → `descripcion` (100) |
| `origen` | `origen_id` | 3 | Descripción → `descripcion` (100) |
| `clasificacion_proveedor` | `clasificacionp_id` | 3 | Descripción → `descripcion` (100) |
| `categoria_proveedor` | `categoriap_id` | 2 | Descripción → `descripcion` (100) |

## 4. Comportamiento común

- Se mantiene la UI/UX construida (terminal verde, 100 % teclado, sin diálogos nativos, lista paginada de 15 + formulario alta / lectura / mantención).
- **El código lo digita el usuario** en el alta; es obligatorio, único, respeta el largo de la columna y **no se edita** después.
- `externalid` no se usa para relacionar tablas.
- Alta con código existente: HTTP `409` nombrando el registro que ya lo usa.
- Ninguna de estas tablas tiene columnas de auditoría ni de estado (activo/inactivo).
- El código se guarda en mayúsculas y sin espacios; el control de duplicados no distingue mayúsculas.
- La descripción (o nombre) es obligatoria, salvo en Niveles de rotación; se recortan los espacios sobrantes. Un campo opcional vacío se graba como `NULL`.

### 4.1 Teclas

| Función | Documento (legacy) | En la aplicación |
|---|---|---|
| Incorpora | F1 | `F3` Nuevo |
| Siguiente | F2 | `↑↓`, `AvPág/RePág` (`F2` = Buscar) |
| Modificar | — | `F4` Editar |
| Grabar | — | `F5` (solo en alta y mantención) |
| Imprimir | F5 | `F5` en la lista y en lectura: **visible**, avisa "Impresión pendiente de implementar" |
| Elimina | F3 | `F6` en la lista y en lectura, con confirmación (§4.2). `F3` es Nuevo |
| Anula | F4 | `Esc` cancela |
| Ventana de ayuda | Esc | `Enter`/`F2` sobre un campo código abre `PosLookupPopup` |
| Retorna | F9 | `F9` Volver |
| Cambiar padre | — | `F8` en la lista de Sub-Familias y Sub-Grupos |

### 4.2 Eliminar

- Borrado **físico** (las tablas no tienen columna de estado), con confirmación en pantalla: `Enter` = Sí, `Esc` = No.
- **Solo si el registro no está en uso.** Si lo está, HTTP `409` indicando quién lo usa y cuántas veces.
- Qué se considera uso hoy (base revisada el 2026-11-30):

| Registro | Lo usa | Cómo se sabe |
|---|---|---|
| Familia | Sus sub-familias (`familia.familia_padre_id`) | Llave foránea |
| Grupo | Sus sub-grupos (`grupo.grupo_padre_id`) | Llave foránea |
| Moneda | Proveedores (`proveedor.codmoneda`) | Sin llave foránea; declarado en la aplicación |

- El resto de las tablas se puede eliminar libremente: en `pos` no hay otra columna que guarde esos códigos. Las tablas `netsuite_*` y `saad_*` no se consideran uso.
- **Al crear una tabla que guarde alguno de estos códigos** (p. ej. la de ítems/productos), hay que agregarlo a `usos` en `TablaDefinicion.ts`; sin llave foránea, la base no impide el borrado.

## 5. Pantallas

### 5.1 Simples (código + descripción)
Aplica a `tipoitems`, `marca`, `marca_producto`, `aplicacion`, `medio_transporte`, `tipo_precio`, `ubicacion_embarque`, `unidad_medida`, `origen`, `clasificacion_proveedor`, `categoria_proveedor`.

Lista (Código · Descripción) y formulario de dos campos, con las etiquetas de cada pantalla legacy.

### 5.2 Con campos propios
- **Monedas:** Código · Nombre · Abreviatura.
- **Niveles de rotación:** Código de Nivel · Días Stock Mínimo (obligatorio, entero ≥ 0, hasta 9 dígitos) · Descripción (opcional).
- En Monedas la abreviatura es opcional.

### 5.3 Jerárquicas: Familia / Sub-Familia y Grupo / Sub-Grupo
- **Familia / Grupo:** lista y mantiene solo registros con padre `NULL`. El campo padre no se muestra y se graba `NULL`.
- **Sub-Familia / Sub-Grupo:** al entrar se elige el padre en un pop-up (`Esc` sin haber elegido vuelve al menú; `F8` cambia de padre desde la lista). Se muestra su código y nombre, solo lectura. La lista muestra los hijos de ese padre y la búsqueda se limita a ellos. El padre de un registro no se cambia. En el alta se digita el código del hijo y su descripción, y el código del padre se graba en `familia_padre_id` / `grupo_padre_id`.
- Solo un nivel: un hijo no puede ser padre.
- **Código único en toda la tabla:** la clave es solo `familia_id` / `grupo_id`, compartida entre padres e hijos. Una sub-familia no puede usar el código de una familia ni el de otra sub-familia (igual en grupos). El alta responde `409` nombrando el registro que lo usa.

## 6. Limitaciones por las tablas actuales

| Tema | Documento / pantalla legacy | Efecto en la aplicación |
|---|---|---|
| Sub-familia y sub-grupo | SAAD925 muestra Familia `001` con Sub-Familia `001` | Ese par no se puede crear; la sub-familia debe llevar otro código (§5.3) |
| Unidad de medida | Pantalla muestra `GL` | Código de 1 carácter |
| Moneda | Pantalla muestra `00` | Código de 1 carácter |
| Marca | Pantalla muestra 3 posiciones | Código de hasta 2 caracteres |
| Marca | El documento pide `pos.indice_marca` | Se usa `pos.marca` (§0 #4) |
| Marca-Producto | "1er carácter del producto" | La columna admite hasta 2 caracteres |
| Categoría de proveedor | El documento dice 3 | Código de hasta 2 caracteres |

**Erratas del documento** (se usan los nombres de la base): Familia (`indicem_id` → `familia_id`), Niveles de rotación (`stock_minimo` → `dias_stock_minimo`), Medios de transporte (`nivelr_id`, `días_stock_minimo` → `mediot_id`, `descripcion`), Tipos de precio (`nivel_rotacion` → `tipo_precio`), Unidades de medida (`nivelr_id` → `unidadmed_id`).

**Datos:** `pos.tipoitems`, código `7`, tiene descripción `B|1234567` (parece dato erróneo; se puede corregir desde su mantenedor).

## 7. Decisiones abiertas

Ninguna. La regla de Eliminar (borrado físico con confirmación, solo si no está en uso) quedó confirmada: §4.2.

## 8. Arquitectura propuesta

Un mantenedor **genérico** en lugar de 17 copias: un backend `src/lib/TablaMaestra/` (`GET/POST/PUT/DELETE /tablas/:tipo`; el código va en el cuerpo en `PUT` y en `?codigo=` en `DELETE`, porque un código como `.` se perdería en la ruta) con una definición fija por tipo en `domain/TablaDefinicion.ts` (tabla, columnas, largos; lista cerrada, SQL calificado con `pos.`) y una pantalla `modules/tabla-maestra/` que se dibuja con esa definición. Las jerárquicas declaran `jerarquia` (columna del padre y nivel): la API recibe `padre` (`?padre=` en la consulta, en el cuerpo al crear y editar).

Agregar una tabla simple = una entrada en `TablaDefinicion.ts` + su opción en `MainMenuPage` (con `tabla`).

Pruebas: `npx jest tests/lib/TablaMaestra` (usan la base real dentro de una transacción que se deshace).

## 9. Plan de construcción

| Etapa | Contenido |
|---|---|
| 1 | ✅ **Construida.** Genérico: consulta, alta y edición, probado con Tipos de Ítems |
| 2 | ✅ **Construida.** Resto de las simples, Monedas y Niveles de rotación; menú |
| 3 | ✅ **Construida.** Familias/Sub-Familias y Grupos/Sub-Grupos |
| 4 | ✅ **Construida.** Eliminar |
| Después | Imprimir |
