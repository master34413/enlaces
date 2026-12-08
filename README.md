# Enlaces

**Tu biblioteca de enlaces en cada nueva pestaña.** Extensión de código abierto para guardar páginas y organizarlas en **organizaciones → espacios → colecciones**, con almacenamiento local y sin cuenta.

Local-first, open-source new-tab extension and bookmark organizer. Built with vanilla JavaScript, Vite and IndexedDB. Also available as a standalone web app / PWA.

## Funciones

- Nueva pestaña con tu biblioteca, búsqueda, sidebar expandida/compacta y modos claro/oscuro/automático.
- Panel de captura: URL y título de la pestaña actual, destino, etiquetas y confirmación antes de guardar.
- «Guardar en Enlaces» desde el menú contextual de páginas y enlaces web. Atajo propuesto: **Alt+Shift+S**.
- Crear organizaciones, espacios y colecciones desde el panel; recordar el último destino de captura.
- Tarjetas compactas o lista, filtros por etiqueta, orden manual/fecha/título/dominio y colores de colección.
- Arrastrar y reordenar enlaces, mover colecciones a otros espacios, convertir una colección en espacio y deshacer operaciones compatibles.
- Importar exportaciones compatibles de Toby y respaldos de Enlaces; exportar JSON con toda la biblioteca.
- Uso sin conexión. Sin analítica ni sincronización con servidores.

Las tarjetas utilizan la vista **Ficha lateral**: dominio y acciones arriba, título y descripción a la izquierda y miniatura opcional a la derecha. Sin imagen, el texto ocupa todo el ancho. El panel de captura tiene modos claro/oscuro y edición de título/URL desplegable.

Las imágenes de vista previa son opcionales. Actívalas desde **Obtener imagen** en el panel o **Actualizar vista previa** en el menú de un enlace. El navegador solicita permiso para consultar los sitios; después, también se intentan obtener imágenes al guardar nuevos enlaces. Las imágenes quedan en una caché local y los títulos existentes no se reemplazan.

## Instalar la extensión

Requisitos para compilar: **Node.js 24 LTS** y npm.

```sh
npm ci
npm run build:extension
```

1. Abre **chrome://extensions** o la página equivalente de extensiones de tu navegador Chromium.
2. Activa **Modo desarrollador** y pulsa **Cargar descomprimida**.
3. Selecciona la carpeta **dist-extension**.
4. Abre una nueva pestaña y acepta el cambio si el navegador pregunta. Fija el icono de Enlaces para guardar la página actual.

No necesitas ejecutar un servidor. La integración se prueba en Chromium. Helium, Chrome, Edge y otros navegadores Chromium pueden cargar extensiones compatibles según sus ajustes y políticas. Firefox y Safari no están verificados. No hay publicación en tiendas de extensiones todavía.

Para generar un ZIP: `npm run package:extension`. El resultado es `release/enlaces-extension-1.1.0.zip`: extráelo a una carpeta permanente y carga esa carpeta. El ZIP contiene la compilación y licencias, sin bibliotecas personales.

Consulta [instalación, uso y migración](docs/EXTENSION.md).

## Migrar desde la PWA

En la PWA, pulsa **Exportar JSON**. En una nueva pestaña de la extensión, selecciona **Importar JSON**, elige el respaldo, revisa los destinos y confirma. El formato v4 conserva organizaciones, espacios, colecciones, títulos, etiquetas, colores y orden; también se aceptan formatos anteriores compatibles.

La PWA y la extensión tienen almacenamientos independientes. No se sincronizan automáticamente. **Exporta respaldos antes de desinstalar o borrar datos del navegador.**

## Desarrollar y probar

```sh
npm ci
npm run dev                # interfaz web en http://127.0.0.1:4173
npm test                   # pruebas unitarias
npm run build              # web/PWA en dist/
npm run build:extension    # Manifest V3 en dist-extension/
```

Para probar cambios como extensión, recompila y pulsa **Recargar** desde la página de extensiones.

Prueba de integración en un perfil aislado:

```sh
npx playwright-core install chromium
npm run test:extension
```

`EXTENSION_CHROMIUM` permite indicar otro ejecutable Chromium de pruebas. Se comprueban nueva pestaña real, captura, destinos, etiquetas, duplicados, persistencia compartida y actualización entre ventanas. No se utiliza tu perfil habitual.

Las comprobaciones históricas de interfaz en `scripts/` utilizan datos sintéticos creados con `layout-fixture.mjs` y un servidor de pruebas en el puerto 4179. Los perfiles `.tmp/`, vídeos y diseños de trabajo no se distribuyen.

## Usar como PWA

Ejecuta `npm run build` y `npm start`, abre `http://127.0.0.1:4173` y espera **Disponible sin conexión**. Instala desde el botón de la app o el menú del navegador. Para actualizar, recompila y pulsa **Actualizar y recargar**. La biblioteca depende del navegador, perfil y origen: `localhost` y `127.0.0.1` tienen almacenamientos diferentes.

## Arquitectura

| Ruta | Responsabilidad |
| --- | --- |
| `src/main.js`, `src/views.js` | Biblioteca, rutas e interacciones |
| `src/collection-detail.*` | Tarjetas/lista del detalle |
| `src/storage.js` | Persistencia atómica en IndexedDB |
| `src/organizations.js`, `src/collection-actions.js`, `src/tags.js` | Organizaciones y operaciones compartidas |
| `src/imports.js` | Importación y respaldos |
| `src/extension/` | Captura, creación de destinos y menú contextual |
| `extension/manifest.json` | Nueva pestaña, permisos y CSP |
| `scripts/service-worker.js` | Caché sin conexión de la PWA |

GitHub aloja el código y las distribuciones. **Tus enlaces permanecen en tu navegador.** Los favicons contactan directamente con sus sitios; consulta los [permisos y la política de privacidad](docs/PRIVACY.md).

## Contribuir y licencia

Lee [CONTRIBUTING.md](CONTRIBUTING.md) para proponer cambios o reportar errores con ejemplos ficticios. CI comprueba pruebas y compilaciones. Las etiquetas `vX.Y.Z` generan una release con el ZIP cuando coinciden con la versión del paquete.

Licencia [MIT](LICENSE). Iconos Lucide bajo licencia ISC; consulta [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
