# Changelog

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
