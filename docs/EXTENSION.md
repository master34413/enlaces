# Extensión de nueva pestaña

## Guardado y acceso rápido · 1.17.0

En la biblioteca, **Añadir enlace** solicita solo la URL y guarda en **Organizar después** de la organización activa. Dentro de una colección se usa la barra de guardado contextual. La edición completa conserva título, destino y etiquetas. Las tarjetas de Galería muestran el espacio y colección vigentes.

El panel agregador permite buscar el destino por colección y espacio. Enter elige el destino; **Guardar enlace** confirma la escritura. Cambiar de organización exige elegir otro destino. El listado se desplaza sin ocultar el destino seleccionado.

**Alt+Shift+O** muestra el selector para guardar la página actual en una colección, sobre la web que estás visitando. Busca por colección o espacio, elige el destino con Enter y confirma con **Guardar enlace**. La página de origen permanece abierta. Escape o Cancelar cierran sin guardar. El comando conserva el identificador interno anterior para mantener las asignaciones personalizadas.

**Alt+Shift+S** abre el panel agregador. Los atajos funcionan con el navegador activo y pueden entrar en conflicto con otras asignaciones. En el pie del panel y en **Biblioteca local → menú → Atajos de teclado** se muestran las teclas realmente asignadas. **Cambiar atajos** abre la configuración nativa. También puedes usar **Elegir colección** desde el panel.

El selector se inserta bajo demanda con los permisos `activeTab` y `scripting`, sin acceso permanente a todos los sitios. En páginas restringidas se abre en una ventana independiente. Cuando la URL no está disponible, permite pegarla. La interfaz recibe del proceso de fondo únicamente el catálogo de destinos y los datos de esa captura; la web anfitriona no recibe la biblioteca.

El selector reutiliza la instancia de la pestaña de origen. Se registran hasta 20 referencias de colecciones abiertas o usadas para guardar, en el almacenamiento local de preferencias, fuera del respaldo JSON y sin navegación privada. Los nombres y recuentos se consultan en la biblioteca vigente; las referencias eliminadas no aparecen.


La extensión utiliza Manifest V3 y sustituye la página de nueva pestaña del navegador por Organum. La biblioteca y el panel de captura comparten IndexedDB bajo el origen de la extensión.

## Instalar en Firefox y Zen

Instala la versión firmada desde [Firefox Add-ons](https://addons.mozilla.org/en-US/firefox/addon/7787aee87d084975832d/). Fija el icono de Organum a la barra de herramientas para guardar la pestaña actual. Si Zen mantiene su página de nueva pestaña, usa **Abrir biblioteca** desde el panel. Cada perfil tiene su propia biblioteca.

### Probar una compilación local

1. En un perfil de prueba, extrae el ZIP en una carpeta nueva. Si trabajas desde el código, usa Node 24, `npm ci` y `npm run package:firefox` y elige la carpeta `dist-extension-firefox`.
2. Abre `about:debugging#/runtime/this-firefox`, selecciona «Cargar complemento temporal» y elige el manifest.json de esa carpeta. Fija el botón de Organum. No uses una instalación temporal como única copia de tus datos.
3. En Firefox, abre una nueva pestaña. Si el navegador conserva su propia página, usa la flecha «Abrir biblioteca» del panel de Organum. Alt+Mayús+S abre la captura si está disponible.
4. En Zen, la barra flotante puede tomar el control de la pestaña nueva. Usa «Abrir biblioteca». Para usar Organum al abrir pestañas, Zen documenta el [modo clásico](https://docs.zen-browser.app/user-manual/urlbar). En about:config cambia solo `zen.urlbar.replace-newtab` a `false` si deseas ese comportamiento. Para deshacerlo, restablece la preferencia. La extensión no la modifica.
5. Para traer una biblioteca, exporta «Toda la biblioteca» o una selección en el navegador de origen. En el nuevo perfil elige «Importar JSON», revisa el destino y compara recuentos y anclados antes de eliminar nada. Exporta los cambios antes de reiniciar o retirar la prueba. El navegador retira los complementos temporales al reiniciar.

El paquete Gecko usa iconos incluidos, imágenes que el navegador entrega al guardar y, en su ausencia, iniciales locales. **Completar información** puede solicitar acceso a los sitios elegidos para consultar vistas previas. Consulta [privacidad y permisos](PRIVACY.md). El guardado en lote solicita el permiso opcional de pestañas cuando activas esa función.

La identidad Gecko se define en scripts/extension-manifest.mjs. Conservarla entre versiones. `npm run lint:firefox` deja el informe completo en web-ext-firefox.log. No enviar a Mozilla sin revisar las advertencias y probar un ciclo real de instalación y actualización firmadas. La preparación de código fuente para revisión no requiere credenciales.

## Instalar desde el código en Chromium

1. Instala Node.js 24 LTS.
2. En la carpeta del proyecto ejecuta `npm ci` y `npm run build:extension`.
3. Abre `chrome://extensions` en Chrome o la página equivalente de extensiones de Helium, Edge u otro Chromium compatible.
4. Activa **Modo desarrollador**, selecciona **Cargar descomprimida** y elige la carpeta **dist-extension** que se acaba de generar. No selecciones la raíz del proyecto ni el ZIP.
5. Abre una nueva pestaña y, si el navegador pregunta, acepta usar Organum como nueva pestaña. Fija su icono a la barra de herramientas.

No necesitas ejecutar `npm start` ni mantener un servidor encendido. La instalación descomprimida se ha probado en Chromium; las políticas o ajustes de cada navegador pueden limitar el reemplazo de nueva pestaña. No hay todavía publicación en Chrome Web Store o Edge Add-ons.

Si descargaste el ZIP de distribución, extráelo a una carpeta permanente y carga esa carpeta con el mismo procedimiento. Conserva esa carpeta: el navegador la utiliza para ejecutar la extensión.

## Guardar y organizar

### Guardar varias pestañas (1.8.0)

En el popup, cambia **Pestaña actual** por **Guardar pestañas**. La primera vez, acepta el permiso opcional para leer títulos y direcciones de las pestañas. Se incluyen las páginas web de esa ventana; **Elegir pestañas** permite quitar algunas dentro del mismo popup.

Escoge organización y espacio. En **Existente**, elige una colección; en **Nueva colección**, escribe su nombre. **Crear colección y guardar** realiza ambas acciones juntas. Las pestañas siguen abiertas. Se omiten las URL repetidas dentro del lote y las que ya están en la colección de destino. Una URL guardada en otra colección se puede guardar también aquí. Los enlaces nuevos mantienen su orden de pestañas al añadirse al final de la colección.

Desde 1.11.1, al abrir la captura individual se indican las ubicaciones de un enlace ya guardado en la organización seleccionada. **Guardar también aquí** conserva las apariciones anteriores. **Mover aquí** permite elegir el origen si hay varias ubicaciones, conserva la identidad y las etiquetas del enlace y ofrece **Deshacer movimiento** en el resultado mientras el popup sigue abierto. El movimiento se valida de nuevo al persistir; si otro cambio impide deshacerlo, no se sobrescribe. Si ya existe en el destino, **Ver enlace guardado** abre su colección sin crear otra copia. Se compara la URL completa normalizada, incluidos parámetros y fragmentos; no se eliminan parámetros de seguimiento.

Si el popup se cierra durante el guardado, la siguiente apertura comprueba la solicitud antes de reintentar. Actualiza conservando la misma instalación y carpeta; la base local se migra a versión 2 para registrar los recibos de guardado. Exporta un JSON antes de actualizar. Una versión anterior del código no debe abrir esa base migrada como método de rollback.

- **Ctrl/Cmd + K** abre el buscador. Filtra por enlaces, etiquetas, colecciones, espacios u organizaciones y elige la biblioteca o todas. Flechas recorren los resultados, Enter abre el seleccionado y Escape cierra. El filtro de texto dentro de una colección permanece separado.
- Escribe el nombre de una etiqueta, con o sin `#`, para encontrarla como resultado propio. El filtro **Etiquetas** abre la vista de esa etiqueta; **Enlaces** muestra los enlaces que coinciden, incluidas sus etiquetas.
- **Anclados** está arriba de Biblioteca. Añade hasta nueve enlaces por organización desde **+** o desde el menú del enlace. Gestionar permite arrastrar, subir/bajar y quitar accesos sin borrar los enlaces; los anclados se incluyen en el respaldo JSON.
- El pie compacto reúne apariencia y **⋯ → Importar JSON / Exportar JSON**.
- La barra izquierda muestra organizaciones. El botón del encabezado abre un selector con búsqueda por nombre, recuentos y estado activo.
- Desde **Etiquetas → editar**, cambia el nombre y color de cada etiqueta. Los colores se conservan en los respaldos JSON; las etiquetas anteriores reciben un color inicial automáticamente.

### Actualizar una instalación descomprimida

Exporta primero tu JSON. Extrae el nuevo ZIP y sustituye los archivos en la **misma carpeta** que Chrome ya tiene cargada. En `chrome://extensions`, pulsa **Recargar** en Organum y abre otra nueva pestaña. Mantén la instalación existente y su ruta para conservar el almacenamiento asociado a su ID; no la desinstales para actualizar.

- En una página web, pulsa el icono **Guardar en Organum** o el atajo **Alt+Shift+S**. El panel toma la URL y título de la pestaña activa al invocarlo. Puedes editarlos antes de guardar.
- Pulsa **Guardar enlace** para enviarlo a **Organizar después**, dentro de la organización activa de la biblioteca. La colección se crea en su espacio predeterminado con el primer guardado; las colecciones **Sin clasificar** existentes se conservan.
- Organización, espacio y colección están siempre visibles. El selector de colección permite buscar y crear destinos; los selectores de organización y espacio también ofrecen creación. Al cambiar de organización se resuelve su destino inicial. Al elegir otro espacio, la selección se limita a sus colecciones. Cada captura nueva vuelve al destino inicial visible.
- Se retiraron «Editar enlace», «Obtener imagen» y el paso posterior «Organizar ahora» del popup. Si la pestaña no es una dirección web guardable, se muestra el formulario excepcional para pegar una URL. La edición sigue disponible en la biblioteca.
- **Organizar después** aparece bajo Etiquetas. Su página muestra 0/1/5/50 o más pendientes, búsqueda, orden y diez por página. Se pueden seleccionar registros de varias páginas y moverlos a una colección, espacio u organización; el lote se confirma completo y se puede deshacer si no hubo cambios posteriores. Los duplicados conservan el lote en origen y permiten elegir otro destino.
- El menú de cada pendiente contiene Mover a colección, Copiar enlace, Anclar/Desanclar, Editar etiquetas, Editar enlace y Eliminar. El espacio físico no muestra otra tarjeta duplicada de la bandeja.
- Los botones de sol/luna cambian entre claro y oscuro, comparten la preferencia con la biblioteca y conservan la selección al reabrir.
- Añade etiquetas y pulsa **Guardar enlace**. El panel confirma el guardado; el enlace aparece también en las nuevas pestañas que ya estaban abiertas.
- Haz clic derecho sobre una página o enlace web y elige **Guardar en Organum** para abrir el formulario con esa dirección. Al guardar un hipervínculo, se usa el dominio como título si no escribes uno; no se consulta el contenido remoto.
- **Abrir biblioteca** lleva al destino del enlace recién guardado o a la biblioteca si todavía no se guardó.
- Los protocolos internos (`chrome://`, `file:`, etc.) no se guardan. El formulario permite pegar manualmente otra URL http/https.

## Imágenes de los enlaces

Dentro de una colección, cambia a Galería para ver las portadas disponibles. Elige **Completar información** en el menú de un enlace para pedir su título, descripción e imagen. Si no hay portada, la galería muestra el dominio y usa un fondo de color basado en el favicon cuando está disponible.

Las vistas previas ya almacenadas funcionan sin conexión. La caché está limitada a 3000 imágenes / 150 MiB y no viaja dentro de los respaldos JSON. Para desactivar las consultas, retira el permiso de sitios desde los detalles de la extensión. Consulta [privacidad](PRIVACY.md).

## Migrar tu PWA

1. En tu PWA actual, usa **Exportar JSON**.
2. Abre una nueva pestaña de la extensión, elige **Importar JSON**, selecciona ese archivo y revisa el resumen antes de confirmar.
3. Las organizaciones, espacios, colecciones, títulos, etiquetas, colores y orden se conservan mediante el respaldo v5 (también se importan v1–v4).

La PWA y la extensión son bibliotecas independientes. La migración no conecta ni sincroniza sus cambios posteriores. GitHub nunca recibe el respaldo ni los enlaces guardados.

## Actualizar

Exporta un respaldo, recompila con `npm run build:extension` en la misma ruta, pulsa **Recargar** en la página de extensiones y recarga las nuevas pestañas abiertas. Cargar la misma extensión con el mismo identificador conserva IndexedDB. Una instalación con otro identificador tiene una biblioteca distinta. Desinstalarla elimina sus datos locales.

## Arquitectura y comprobación

- `extension/manifest.json`: permisos, acción, nueva pestaña y CSP.
- `src/extension/background.js`: menú contextual y traspaso temporal de la captura.
- `src/extension/popup.js`: interfaz de captura y creación de destinos, sin inyectar scripts en sitios.
- `src/extension/capture.js`: validación y guardado a través de las operaciones compartidas.
- `vite.config.js`: compilación web/PWA separada de la compilación de extensión. Scripts empaquetados, sin código remoto ni scripts inline.
- `scripts/package-extension.mjs`: genera ZIP portátil con los archivos compilados y las licencias.

`npm test` verifica operaciones y captura. Para la prueba de integración, instala un Chromium de Playwright compatible (`npx playwright-core install chromium`) y ejecuta `npm run test:extension`. También puedes indicar su ejecutable mediante la variable `EXTENSION_CHROMIUM`. Siempre usa un perfil nuevo bajo `.tmp/extension/`.

La prueba integra nueva pestaña real, creación de destinos, etiquetas, duplicados, almacenamiento compartido, destino rápido, traspaso de captura contextual y actualización de una biblioteca abierta. `npm run test:quick-save` comprueba además guardado y movimiento, recuperación de un error de escritura, cancelación y adaptación a 320/360/400 px, textos largos, RTL y zoom real del 200 %. El traspaso contextual usa un payload de prueba en `chrome.storage.session`; el clic físico del menú del navegador y el atajo se deben verificar manualmente en el navegador de destino.

`npm run test:action-popup` abre el **popup nativo de la barra** con `chrome.action.openPopup`, sin fijar su viewport. Comprueba su tamaño, selector de ocho temas sin recorte, botones alcanzables mediante eventos de ratón, guardado, creación de una colección y organización del mismo enlace. Esta prueba cubre el dimensionamiento automático que no se verifica abriendo `popup.html` dentro de una pestaña.

`npm run test:previews` usa un servidor de prueba local, un dominio de prueba resuelto a loopback y un perfil aislado. Comprueba que sin permiso no se hacen solicitudes, y después simula solo la comprobación de permiso para probar HTTP, lectura de metadatos, decodificación y compresión de imagen reales, caché y recarga sin conexión. El diálogo nativo de concesión opcional no se automatiza ni se considera verificado por esta prueba.

Fuentes: [override de páginas](https://developer.chrome.com/docs/extensions/develop/ui/override-chrome-pages), [activeTab](https://developer.chrome.com/docs/extensions/develop/concepts/activeTab), [contextMenus](https://developer.chrome.com/docs/extensions/reference/api/contextMenus), [CSP de extensiones](https://developer.chrome.com/docs/extensions/reference/manifest/content-security-policy).


### Correcciones de interfaz 1.3.1

El selector para anclar utiliza la misma estructura visual de Ctrl K: entrada de búsqueda superior sin borde duplicado, contexto de organización, contador n/9, resultados compactos y ayuda de teclado. Flechas recorren los resultados disponibles, Enter ancla y Escape cierra. Los accesos ya anclados se identifican y no se duplican. Los títulos largos se limitan visualmente a dos líneas; la búsqueda conserva el título completo.

El menú de tres puntos de enlaces ofrece Copiar URL como segunda opción y Anclar en accesos rápidos como tercera; cambia a Quitar de anclados al estar fijado. Se corrigió el desbordamiento horizontal ajustando ancho de menú, columnas y texto, conservando el scroll vertical solo cuando hace falta en ventanas bajas.

Comprobado con scripts/check-pin-picker.mjs (50 resultados iniciales, consulta, flechas/Enter, lista y tarjetas, menús a 1440 y 320 px, selector móvil), scripts/check-sidebar-v2.mjs y la prueba real de extensión en Chromium. Distribución: release/enlaces-extension-1.3.1.zip.


### Acciones de enlaces 1.3.2

La lista de enlaces ofrece Abrir, Copiar enlace y Más en una zona de acciones alineada. Copiar usa la operación existente y confirma el resultado. Se retiraron del menú de enlaces «Mover a posición…» y «Actualizar vista previa»; siguen disponibles mover a otra colección, subir, bajar y anclar.

Verificación de layout acotada a las filas y su menú: scripts/check-link-actions.mjs, títulos largos, 1440/720/375/320 px y direcciones LTR/RTL, sin superposición ni desbordamiento horizontal. Se comprobó la URL enviada a Clipboard mediante un adaptador de prueba. Zoom real de navegador al 200 % y traducción alemana: no verificados en esta revisión; no se afirma cobertura de toda la aplicación.

| Severidad | Ubicación | Antes | Después | Motivo |
| --- | --- | --- | --- | --- |
| Baja | src/views.js, src/style.css · acciones de tabla | Copiar requería abrir el menú | Abrir, copiar y menú comparten una zona estable con espacio reservado | Controles reconocibles y alineados; no se superponen a 320 px |

Approve para el alcance inspeccionado de las acciones de tabla en los tamaños y direcciones indicados.

### Diseño y apariencias 1.4.0

Se implementaron los ocho temas y el selector compartido con el popup, la sidebar con buscador encima de los accesos rápidos, el acabado aprobado Upgrade · Doble aro, la cabecera compacta y las colecciones sin trazos intensos. El botón + de Anclados ahora pide solo una URL y reutiliza enlaces existentes; la creación y el límite de nueve se comprueban en una única transacción.

Consulta [cambios, pruebas e instrucciones de actualización de 1.4.0](RELEASE-1.4.0.md). El flujo de anclar por búsqueda descrito en 1.3.1 queda sustituido por el de URL. No desinstales la extensión al actualizar: reemplaza los archivos en su carpeta de carga y pulsa Recargar.

### Contorno de colecciones 1.4.1

Corregida la cascada de estilos exclusiva de la extensión compilada: las tarjetas neutrales recuperan su superficie, y las coloreadas mantienen la cabecera y el pie integrados. Se añade un único borde suave de 1 px. Verificado con una biblioteca ficticia de 4.589 colecciones y 27.906 enlaces, en los ocho temas. [Causa y comprobaciones](RELEASE-1.4.1.md).

### Lista e iconos 1.4.2

Nuevo icono de colección, lista de enlaces más ligera y hover de espacios distinguible de la selección. [Cambios y actualización](RELEASE-1.4.2.md).

### Tarjetas V9 y contadores 1.4.3

Implementadas las tarjetas V9, los contadores con relieve de color por tema y un indicador recto al arrastrar. [Cambios y comprobaciones](RELEASE-1.4.3.md).

### Cabecera V9 completa 1.4.4

Retiradas las marcas laterales señaladas, completada la barra de filtros del diseño Blanco y actualizado el icono de colección con suma. [Cambios](RELEASE-1.4.4.md).

### Contadores discretos 1.4.5

Numeración V12 sin cápsula ni sombra, en el tono secundario del tema y con alineación estable. [Cambios y comprobaciones](RELEASE-1.4.5.md).

### Etiquetas V13 · 1.4.6

Etiquetas más vivas y ligeras, con punto de color y sin borde ni sombra, adaptadas a los ocho temas. [Cambios y comprobaciones](RELEASE-1.4.6.md).

### Marca Organum · 1.4.7

Nombre y clip de Organum aplicados a la extensión, captura y PWA. [Cambios, compatibilidad y validación](RELEASE-1.4.7.md). El paquete actual es `release/organum-extension-1.4.7.zip`.

### Rendimiento · 1.4.8

Corregida la recreación de iconos al reordenar y limitado el DOM del selector de colecciones. [Entrega](RELEASE-1.4.8.md) y [auditoría e investigación](AUDIT-RENDIMIENTO-2026-12-10.md). Paquete: `release/organum-extension-1.4.8.zip`.

### Captura y bandeja · 1.6.0

Captura con destino visible, sidebar compacta corregida y Organizar después con selección, búsqueda y movimiento en lote. [Plan detallado](PLAN-IMPLEMENTACION-1.6.0.md) y [entrega, pruebas y actualización](RELEASE-1.6.0.md). Paquete actual: `release/organum-extension-1.6.0.zip`. Pruebas específicas: `npm run test:action-popup`, `npm run test:quick-save`, `npm run test:organizer` y `npm run test:extension`.

### Colores V20 y orden V21 · 1.7.0

En cada espacio, usa Ordenar junto a Contraer todo. El criterio se recuerda por espacio y conserva el orden Manual. En Manual puedes arrastrar colecciones o usar Cambiar posición desde su menú. Las fechas de creación ausentes no se inventan. La cabecera, el pie y el borde de las tarjetas usan las nuevas paletas; Ámbar ahora se muestra como Amarillo. [Plan](PLAN-IMPLEMENTACION-1.7.0.md) y [entrega y comprobaciones](RELEASE-1.7.0.md). Paquete actual: `release/organum-extension-1.7.0.zip`.
