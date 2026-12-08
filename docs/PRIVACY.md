# Privacidad y almacenamiento

Enlaces guarda organizaciones, espacios, colecciones, etiquetas y enlaces en IndexedDB dentro del perfil del navegador. No requiere cuenta, no utiliza analítica y no sincroniza la biblioteca con GitHub ni con un servidor.

La PWA y la extensión tienen orígenes distintos y bibliotecas independientes. Para migrar, exporta un respaldo JSON desde la PWA e impórtalo desde la nueva pestaña de la extensión. Desinstalar la extensión o borrar sus datos elimina la biblioteca local: exporta respaldos antes.

## Permisos de la extensión

| Permiso | Uso |
| --- | --- |
| `activeTab` | Leer URL y título de la pestaña al invocar el panel. No se inyectan scripts ni se lee el contenido de la página. |
| `contextMenus` | Añadir «Guardar en Enlaces» para páginas y enlaces web. |
| `storage` | Recordar el último destino y pasar temporalmente la URL/título del menú contextual al panel de captura. |
| `unlimitedStorage` | Permitir bibliotecas grandes sin el límite ordinario de cuota de la extensión. El dispositivo debe tener espacio libre y el usuario debe mantener respaldos. |

No se solicita acceso permanente a todos los sitios, historial, cookies ni acceso al sistema de archivos. El menú contextual abre el formulario y solo guarda cuando se confirma.

Los favicons se solicitan al sitio de cada enlace visible mediante `/favicon.ico`, sin enviar la ruta guardada como referencia. Esto puede comunicar tu dirección IP al sitio. Si no hay conexión o falla la carga, se muestra la inicial. Las miniaturas de páginas y su contenido no se descargan. Abrir un enlace inicia la conexión habitual con su sitio.

Los respaldos JSON contienen los datos de la biblioteca en texto legible; compártelos únicamente si deseas compartir su contenido. Los archivos de respaldo no forman parte del código fuente público.

La extensión funciona sin servidor local. GitHub aloja el código y paquetes de distribución; no aloja tus enlaces.
