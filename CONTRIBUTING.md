# Contributing to Organum

English and Spanish reports are welcome. Use Node.js 24 LTS and run `npm ci`.

1. Create a branch for your change and use `npm run dev` for the web interface.
2. Run `npm test` and `npm run build`. If you touch extension code, build with `npm run package:extension` and `npm run package:firefox`.
3. To verify capture and quick-add in Chromium, install the test browser with `npx playwright-core install chromium`, then run `npm run test:action-popup` and `npm run test:quick-save` against the built Chromium extension. Test Firefox-specific changes in a clean Firefox profile using the [extension guide](docs/EXTENSION.md).
4. In the PR, describe the user-visible change and what you verified. Use synthetic URLs and labels in fixtures and screenshots.

## Pautas y errores

Mantén la compatibilidad con los respaldos existentes, las escrituras atómicas en IndexedDB y el aislamiento entre organizaciones. Añade pruebas cuando cambies importación, persistencia u operaciones de enlaces. Las cadenas importadas o provenientes de pestañas son datos: no deben interpretarse como HTML.

La extensión utiliza Manifest V3, scripts incluidos en el paquete y permisos limitados. Explica cualquier permiso nuevo en `docs/PRIVACY.md`. La interfaz debe funcionar con teclado, en claro/oscuro y sin conexión.

Las pruebas de navegador deben usar perfiles aislados y datos sintéticos. Nunca añadas bibliotecas exportadas, perfiles, credenciales ni capturas con enlaces privados al repositorio.

Para reportar un error, incluye pasos, versión del navegador/extensión y el resultado esperado. Si adjuntas un JSON, crea un ejemplo mínimo con URL y nombres ficticios.
