# Changelog

## 1.20.0 — Preview settings

- Open Local library → Settings to manage automatic covers and local tab captures separately.
- Review HTTPS access before enabling downloads. Clearing previews now explains which settings are kept.

## 1.19.0 — Filter, organize and archive

- Filter links by multiple tags. Searching the tag list keeps your selection intact.
- Browse Organize Later by date, domain or tag. Select a day or individual links without shifting the list.
- Archive links and restore them from the library menu.
- Open the library directly from Quick Save.
- Improve automatic link previews and add optional local snapshots.
- Fix name entry when creating spaces in Firefox and Zen.

## 1.18.0 — Quick save

- Save the current page to a recent collection or search across spaces with Alt + Shift + O.
- Choose a destination from the context menu or open the toolbar panel with Alt + Shift + S.
- See the collection path in the gallery and save a first link with just its URL.
- Improve keyboard selection and scrolling in large libraries.

## 1.16.5 — Firefox Add-ons

This summary covers changes since the previous public GitHub release, v1.1.0.

- Save the current page or selected tabs, with an overview of duplicates and a destination you can check before saving.
- Switch between Cards, Rows and Header in a space, and between List and Gallery in a collection. Links can have their own background color.
- Paste a URL directly into a collection, or confirm before opening all its links in new tabs.
- Find links, tags, collections, spaces and organizations with the global search. Pin links and collections in the sidebar.
- Use optional page metadata and image previews, updated favicon handling, and solid gallery placeholders when a cover is unavailable.
- Get started with the English or Spanish welcome guide. The theme picker includes Slate.
- Import and export selected parts of your library as JSON.

[Firefox version history](https://addons.mozilla.org/en-US/firefox/addon/7787aee87d084975832d/versions/) · [Earlier GitHub releases](https://github.com/master34413/organum/releases)

## 1.1.0

- Ficha lateral para enlaces: dominio y acciones arriba, contenido y miniatura a los lados, sin hueco de imagen cuando no existe. Se conserva la opción de lista.
- Panel de captura inspirado en el diseño aprobado: claro/oscuro sincronizado con la biblioteca, edición separada de título/URL, destinos compactos y confirmación con acceso a la colección.
- Selector de colección con búsqueda y creación; creación de organizaciones y espacios desde sus selectores. Etiquetas opcionales en un panel desplegable.
- Vistas previas opcionales mediante permisos de sitio concedidos por el usuario. Open Graph/Twitter, descripción y copia local WebP, sin reemplazar títulos ni ejecutar HTML remoto.
- Actualizar vista previa desde el menú de enlaces existentes; obtener imágenes al guardar nuevos enlaces después de activar la función.
- Caché separada, limitada a 160 imágenes / 32 MiB, con uso sin conexión y retirada de las más antiguas.
- Pruebas de integración de extensión y vistas previas en CI, además de las pruebas unitarias y compilaciones.

## 1.0.0

- Primera versión pública de Enlaces como extensión Manifest V3 de nueva pestaña.
- Captura de páginas/enlaces, organizaciones, espacios, colecciones y etiquetas con almacenamiento local.
- Biblioteca web/PWA, importación/exportación JSON, tarjetas/lista, orden, colores y arrastre con deshacer.
