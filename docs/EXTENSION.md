# Extensión de nueva pestaña

La extensión utiliza Manifest V3 y sustituye la página de nueva pestaña del navegador por Enlaces. La biblioteca y el panel de captura comparten IndexedDB bajo el origen de la extensión.

## Instalar desde el código

1. Instala Node.js 24 LTS.
2. En la carpeta del proyecto ejecuta `npm ci` y `npm run build:extension`.
3. Abre `chrome://extensions` en Chrome o la página equivalente de extensiones de Helium, Edge u otro Chromium compatible.
4. Activa **Modo desarrollador**, selecciona **Cargar descomprimida** y elige la carpeta **dist-extension** que se acaba de generar. No selecciones la raíz del proyecto ni el ZIP.
5. Abre una nueva pestaña y, si el navegador pregunta, acepta usar Enlaces como nueva pestaña. Fija su icono a la barra de herramientas.

No necesitas ejecutar `npm start` ni mantener un servidor encendido. La instalación descomprimida se ha probado en Chromium; las políticas o ajustes de cada navegador pueden limitar el reemplazo de nueva pestaña. No hay todavía publicación en Chrome Web Store o Edge Add-ons.

Si descargaste el ZIP de distribución, extráelo a una carpeta permanente y carga esa carpeta con el mismo procedimiento. Conserva esa carpeta: el navegador la utiliza para ejecutar la extensión.

## Guardar y organizar

- En una página web, pulsa el icono **Guardar en Enlaces** o el atajo **Alt+Shift+S**. El panel toma la URL y título de la pestaña activa al invocarlo. Puedes editarlos antes de guardar.
- Elige organización, espacio y colección. El último destino se recuerda. Puedes filtrar colecciones por nombre y crear cualquiera de los tres niveles sin salir del panel.
- El selector de colección abre un buscador y la opción **Crear colección**. Los selectores de organización y espacio incluyen su respectiva opción de creación. **Editar título o URL** abre una vista breve con **Aplicar cambios** y **Cancelar**.
- Los botones de sol/luna cambian entre claro y oscuro, comparten la preferencia con la biblioteca y conservan la selección al reabrir.
- Añade etiquetas y pulsa **Guardar enlace**. El panel confirma el guardado; el enlace aparece también en las nuevas pestañas que ya estaban abiertas.
- Haz clic derecho sobre una página o enlace web y elige **Guardar en Enlaces** para abrir el formulario con esa dirección. Al guardar un hipervínculo, se usa el dominio como título si no escribes uno; no se consulta el contenido remoto.
- **Abrir biblioteca** lleva al destino del enlace recién guardado o a la biblioteca si todavía no se guardó.
- Los protocolos internos (`chrome://`, `file:`, etc.) no se guardan. El formulario permite pegar manualmente otra URL http/https.

## Imágenes de los enlaces

Pulsa **Obtener imagen** en el panel para activar las vistas previas. El navegador pide un permiso opcional de acceso a sitios web. Se busca `og:image` o una imagen de Twitter y se guarda una copia local; también se consulta una descripción si existe. No se sustituye el título que hayas escrito o importado.

Después de activarlas, guardar nuevos enlaces intenta obtener la imagen en segundo plano: el guardado no espera al sitio. Para enlaces antiguos, abre **··· → Actualizar vista previa**. Si una página no proporciona una imagen válida, la ficha utiliza el espacio para el texto. No se amplía el favicon.

Las vistas previas ya almacenadas funcionan sin conexión. La caché está limitada a 160 imágenes / 32 MiB y no viaja dentro de los respaldos JSON. Para desactivar las consultas, retira el permiso de sitios desde los detalles de la extensión. Consulta [privacidad](PRIVACY.md).

## Migrar tu PWA

1. En tu PWA actual, usa **Exportar JSON**.
2. Abre una nueva pestaña de la extensión, elige **Importar JSON**, selecciona ese archivo y revisa el resumen antes de confirmar.
3. Las organizaciones, espacios, colecciones, títulos, etiquetas, colores y orden se conservan mediante el respaldo v4.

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

La prueba integra nueva pestaña real, creación de destinos, etiquetas, duplicados, almacenamiento compartido, último destino, traspaso de captura contextual y actualización de una biblioteca abierta. El traspaso contextual usa un payload de prueba en `chrome.storage.session`; el clic físico del menú del navegador y el atajo se deben verificar manualmente en el navegador de destino.

`npm run test:previews` usa un servidor de prueba local, un dominio de prueba resuelto a loopback y un perfil aislado. Comprueba que sin permiso no se hacen solicitudes, y después simula solo la comprobación de permiso para probar HTTP, lectura de metadatos, decodificación y compresión de imagen reales, caché y recarga sin conexión. El diálogo nativo de concesión opcional no se automatiza ni se considera verificado por esta prueba.

Fuentes: [override de páginas](https://developer.chrome.com/docs/extensions/develop/ui/override-chrome-pages), [activeTab](https://developer.chrome.com/docs/extensions/develop/concepts/activeTab), [contextMenus](https://developer.chrome.com/docs/extensions/reference/api/contextMenus), [CSP de extensiones](https://developer.chrome.com/docs/extensions/reference/manifest/content-security-policy).
