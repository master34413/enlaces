# Contribuir a Enlaces

Requisitos: Node.js 22.12+ o 24 LTS y npm.

1. Crea una rama para el cambio.
2. Ejecuta `npm ci` y `npm run dev` para desarrollar la interfaz.
3. Usa `npm run build:extension` para generar la extensión en `dist-extension/`.
4. Carga esa carpeta desde la página de extensiones de tu navegador en modo desarrollador. Tras recompilar, recarga la extensión y sus páginas.
5. Ejecuta `npm test`, `npm run build` y `npm run build:extension` antes de proponer un cambio.

Mantén la compatibilidad con los respaldos existentes, las escrituras atómicas en IndexedDB y el aislamiento entre organizaciones. Añade pruebas cuando cambies importación, persistencia u operaciones de enlaces. Las cadenas importadas o provenientes de pestañas son datos: no deben interpretarse como HTML.

La extensión utiliza Manifest V3, scripts incluidos en el paquete y permisos limitados. Explica cualquier permiso nuevo en `docs/PRIVACY.md`. La interfaz debe funcionar con teclado, en claro/oscuro y sin conexión.

Las pruebas de navegador deben usar perfiles aislados y datos sintéticos. Nunca añadas bibliotecas exportadas, perfiles, credenciales ni capturas con enlaces privados al repositorio.

Para reportar un error, incluye pasos, versión del navegador/extensión y el resultado esperado. Si adjuntas un JSON, crea un ejemplo mínimo con URL y nombres ficticios.
