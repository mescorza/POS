# Mantención de Ítems/Productos

Documento de origen: `docs/ESP_MAR_002.docx`. Menú `01 Maestros Centrales → 02 Mantenedor de
Items/Productos → 01 Mantención de Items/Productos`.

Las tablas se usan tal como están; no se modifican.

## 1. Decisiones

1. **Códigos:** `item_id` es secuencial. `coditem1`, `coditem2` y `codempresa` los digita el usuario.
2. **F3 (Eliminar)** es una eliminación lógica por estado: el ítem queda Inactivo (§3 quinquies).
3. **Costo Promedio** = `preciocosto`.
4. **Estado** = `codestado`, en el recuadro junto a Desc. Corta.
5. **Índice Marca** queda libre por ahora.
6. Un campo sin columna asignada se muestra vacío, de sólo lectura, ocupando su espacio.

## 2. Etapas

| Etapa | Contenido | Estado |
|---|---|---|
| 1 | Consulta: lista, búsqueda y ficha (SAAD011 y SAAD065) | ✅ |
| 2 | Modificación | ✅ |
| 3 | Alta | ✅ |
| 4 | Descripción extendida (SAAD238, `pos.item_desc_larga`, hasta 20 líneas, paramétrico) | ✅ |

## 3. Consulta (etapa 1)

- Lista paginada (15 por página), ordenada por Código Ítem.
- `F2` busca por Código Ítem (`016-334`, o `016-` para todos los de ese primer código), Código
  Empresa o Descripción. Al buscar quedan primero el código exacto y los códigos empresa que
  empiezan con lo digitado.
- `Enter` abre la ficha; `AvPág/RePág` alterna las dos pantallas; `Esc` vuelve a la lista y `F9`
  al menú.
- API: `GET /items?q&page&size` y `GET /items/:id`.

## 3 bis. Modificación (etapa 2)

- `F4` modifica desde la ficha; `F5` (o `F1`) graba; `Esc`/`F9` cancela y, si hay cambios, pide
  confirmar. `AvPág/RePág` cambia de pantalla sin perder lo escrito.
- `Enter` avanza. En los campos de lista (Proveedor, Origen, Aplicación, Tipo de Ítem, Familia,
  Sub-Familia) `Enter`, `F2` o escribir abre la ventana de búsqueda; `Supr` deja en blanco los
  opcionales. Los de valores fijos se cambian con una tecla (la pantalla indica cuáles).
- **Sólo se graba y se valida lo que cambia**, así los datos migrados que hoy incumplen una regla
  no impiden modificar otros campos. Se anota `usuarioultmmodificacion` y
  `fechaultmmodificacion`.
- API: `PATCH /items/:id` con `{ cambios: { campo: valor }, usuario }`.

### Reglas

| Campo | Regla |
|---|---|
| Código Ítem | No se modifica |
| Desc. Corta | Obligatoria, hasta 40 |
| Código Empresa | Obligatorio, hasta 20, en mayúsculas, único entre todos los ítems |
| Cod. Proveed. | No se puede dejar en blanco; único entre los ítems del mismo proveedor (se revisa también al cambiar de proveedor) |
| C.Universal | Opcional, hasta 20 |
| Proveedor, Tipo de Ítem | Obligatorios; deben existir |
| Origen, Aplicación, Familia | Opcionales; deben existir |
| Sub-Familia | Opcional; requiere Familia y debe ser de ella. Cambiar de Familia la deja en blanco |
| Estado | V, O o I. "E" (Eliminado) no se puede asignar: eliminar es dejar el ítem Inactivo (§3 quinquies) |
| Item WEB, Lealtad, IVA | S, N o en blanco |
| Seriado | Sí (1) o No (0) |
| Rot. Logística | A, M, B o en blanco |
| Procedencia | I, N, S o en blanco |
| Peso, medidas, stocks | Desde 0, hasta 2 decimales; en blanco = sin valor |
| Días Reposición | Entero desde 0 |
| Stock Máximo | No menor que el Mínimo (se revisa al cambiar alguno) |

Sólo lectura: Fecha Incorporación, Fecha de Costo, Costo Promedio, Contr. Saldos (falta confirmar
qué significan 0 y 1) y todos los campos libres.

## 3 ter. Alta (etapa 3)

- `F6` crea un ítem, desde la lista o desde una ficha. Se abre la ficha en blanco, con las dos
  pantallas y las mismas teclas de la modificación. `F5` (o `F1`) graba; `Esc`/`F9` cancela, pide
  confirmar si ya se escribió algo y vuelve a la lista.
- Al grabar queda abierta la ficha del ítem nuevo y la lista queda filtrada por su código (`F2`
  para buscar otra cosa).
- `item_id` lo asigna la secuencia y `fechacreacion` es la fecha del día. Se anota
  `usuarioultmmodificacion` y `fechaultmmodificacion`.
- API: `POST /items` con `{ valores: { codItem1, codItem2, campo: valor }, usuario }`; responde 201
  con el ítem, 400 si un dato no es válido y 409 si un código está repetido.

### Reglas

Valen las de la modificación, aplicadas a todos los campos, más:

| Campo | Regla |
|---|---|
| Código Ítem, primera parte | Obligatoria, 3 letras o números, en mayúsculas |
| Código Ítem, segunda parte | Obligatoria, de 1 a 999 |
| Código Ítem completo | No puede existir (índice único `idx_unique_coditems`) |
| Desc. Corta, Código Empresa, Proveedor, Cod. Proveed., Tipo de Ítem | Obligatorios |
| Estado | Vigente si no se cambia |
| Seriado | No si no se cambia |
| Resto de los campos de pantalla | Pueden quedar en blanco |

### Columnas que no están en pantalla

Se graban como en los ítems sin movimientos ya existentes:

| Columnas | Valor |
|---|---|
| `coduniversal`, `unidadmedida` | En blanco |
| `fabricante` | Código del proveedor elegido |
| `codigomonea` | `00` |
| `grupo` | `999` |
| `cuentacontable`, `preciovta2`, `cantidadmovbodega`, `totalmoveliminados`, `preciocosto` | 0 |
| `fechaultimomov`, `fechacosto` | 01/01/1900 (sin fecha) |
| `indexistencia` | `0` |

Las demás opcionales que no están en pantalla (entre ellas `subgrupo`, `marca` y `modelo`) quedan
sin valor (`NULL`).

## 3 quater. Descripción extendida (etapa 4)

- `F7` abre la descripción extendida del ítem que se está consultando (la especificación usa `F12`,
  que en el navegador abre las herramientas de desarrollo). El recuadro **Desc. Extend.** de la
  ficha muestra `Sí` cuando el ítem tiene texto.
- La ventana muestra el Código Empresa y la Desc. Corta (sólo lectura) y hasta 16 líneas a la vez,
  de 76 caracteres; con más líneas, la ventana acompaña a la línea actual.
- `↑↓` cambian de línea; `Enter` pasa a la siguiente y, en la última, agrega una. `F4` inserta una
  línea sobre la actual, `F3` borra la actual (pide confirmar) y `F2` borra toda la descripción
  (pide confirmar y graba de inmediato). `F5` (o `F1`) graba; `Esc`/`F9` cancela y, si hay cambios,
  pide confirmar.
- Se graba reemplazando todas las líneas, numeradas desde 1. No se guardan espacios al final de
  una línea ni líneas vacías al final; las vacías intermedias sí. Se anota `usuarioultmmodificacion`
  y `fechaultmmodificacion` del ítem.
- **Máximo de líneas: 20**, parametrizable con la variable de entorno `ITEM_DESC_EXT_MAX_LINEAS`
  (el servidor la lee en cada consulta). La columna admite 100 caracteres por línea; la pantalla
  usa 76, como la legacy.
- API: `GET /items/:id/descripcion-extendida` → `{ lineas, maxLineas }` y
  `PUT /items/:id/descripcion-extendida` con `{ lineas, usuario }` (400 si una línea tiene saltos de
  línea o más de 100 caracteres, o si hay más líneas que el máximo; 404 si el ítem no existe).
  La ficha (`GET /items/:id`) incluye `lineasDescExtendida`.
- No se implementa el bloqueo "Registro en Uso".

## 3 quinquies. Eliminar (F3)

- `F3`, desde la lista (el ítem seleccionado) o desde la ficha, pide confirmar (`Enter` = Sí, `Esc` =
  No) y deja el ítem **Inactivo** (`codestado` = `I`). El registro no se borra.
- Sobre un ítem que ya está Inactivo, `F3` ofrece reactivarlo (**Vigente**, `V`).
- Un ítem en estado Eliminado (`E`, datos migrados) no cambia: se avisa.
- Los ítems inactivos siguen apareciendo en la lista, con su estado. También se puede cambiar el
  estado con `F4` (Vigente, Obsoleto, Inactivo).
- Usa `PATCH /items/:id` con `{ cambios: { estado }, usuario }` y anota quién y cuándo modificó.
- No se implementan los motivos de bloqueo de la especificación (saldo, notas de venta, pedidos,
  órdenes de compra, fórmulas, recepción de servicio técnico) ni la confirmación con el WMS.

## 4. Campos

### Pantalla 1 (SAAD011)

| Campo | Columna de `pos.item` | Observación |
|---|---|---|
| Código Ítem | `coditem1` – `coditem2` | `coditem2` se muestra con 3 dígitos |
| Fecha Incorporación | `fechacreacion` | 01/01/1900 se muestra vacía |
| Desc. Corta | `descripcion` | |
| Desc. Extend. | `pos.item_desc_larga` | Indicador `Sí` si tiene líneas; el texto se mantiene con `F7` |
| Estado | `codestado` | V Vigente, O Obsoleto, E Eliminado, I Inactivo; otro valor, el código |
| Item WEB | `indweb` | S/N |
| Código Empresa | `codempresa` | |
| C.Universal | `codigouniversal` | **Por confirmar:** el documento dice `coduniversal`, casi vacía |
| Cod. Fábrica | — | **Por confirmar:** el documento dice `fabricante`, que guarda el código del proveedor |
| Proveedor | `proveedor_id` → `codproveedor` y razón social | |
| Cod. Proveed. | `codigofabrica` | **Por confirmar:** `codproveedor` no existe en `pos.item` |
| Origen | `origen` | |
| Cod. Aplicación | `codigoaplicacion` + `pos.aplicacion` | |
| Medida | `peso`, `altura`, `largo`, `ancho` | Mismo dato que en la pantalla 2 |
| Tipo de Ítem | `tipoitem` + `pos.tipoitems` | |
| Rot. Logística | `nivelrotacion` + `pos.nivel_rotacion` | Sin registro: A Alta, M Media, B Baja. **Por confirmar** (el ejemplo legacy sugiere que es la comercial) |
| Familia / Sub-Familia | `codfamila` (así se llama), `codsubfamilia` + `pos.familia` | La sub-familia se busca dentro de su familia |
| Procedencia | `indprocedencia` | I Importado, N Nacional, S Sin Corrección |
| Stock Mínimo / Máximo | `stockminimo`, `stockmaximo` | |
| Fecha de Costo | `fechacosto` | |
| Costo Promedio | `preciocosto` | |

Libres: Desc. Web, Otros OEM, Cod. U.P.C., Otr. Proveeds.,
Cod. Clntes, Modelos (`pos.modelo` no existe), Oferta, Índice Marca, Rot. Comercial, Stock Máximo
de Picking, Calidad y x Suc.

### Pantalla 2 (SAAD065)

| Campo | Columna | Observación |
|---|---|---|
| Contr. Saldos | `indexistencia` | Muestra 0/1. **Por confirmar** cuál significa "Sí" |
| Seriado | `indseriado` | 1 Sí, 0 No |
| Días Reposición | `tiemporeposicion` | |
| Peso, Alto, Ancho, Largo | `peso`, `altura`, `ancho`, `largo` | |
| Lealtad Comercial | `lealtadcomercial` | S/N |
| Gravado IVA | `afectoiva` | S/N |

Libres: Posición Arancelaria y Cuenta Contable.

## 5. Pendiente de definir

- Las columnas marcadas "Por confirmar" quedaron como se muestran en la etapa 1 y la etapa 2
  graba en ellas (C.Universal en `codigouniversal`, Cod. Proveed. en `codigofabrica`, Rot.
  Logística en `nivelrotacion`).
- Estado "P": se muestra y se conserva, pero no se puede asignar mientras no se sepa qué significa.
- Los datos actuales ya incumplen "obligatorio y sin duplicados" (códigos empresa repetidos, ítems
  sin código de proveedor): por eso la validación se aplica sólo al crear o cambiar el valor. No hay
  índice único en la base para Código Empresa ni Cod. Proveed., así que dos grabaciones
  simultáneas podrían repetirlos (el Código Ítem sí está protegido).
