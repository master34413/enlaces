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

La instalación no solicita acceso a todos los sitios. No se solicita historial, cookies ni acceso al sistema de archivos. El menú contextual abre el formulario y solo guarda cuando se confirma.

Los favicons se solicitan al sitio de cada enlace visible mediante `/favicon.ico`, sin enviar la ruta guardada como referencia. Esto puede comunicar tu dirección IP al sitio. Si no hay conexión o falla la carga, se muestra la inicial. Abrir un enlace inicia la conexión habitual con su sitio.

## Vistas previas opcionales

**Obtener imagen** o **Actualizar vista previa** solicita de forma opcional acceso a sitios http/https. El acceso permite consultar los metadatos públicos y descargar la imagen indicada, incluso si está en un CDN de otro dominio. La extensión no inyecta código en las páginas, no ejecuta el HTML descargado y no envía cookies ni referencia de navegación en estas consultas.

Al conceder el permiso se activan también los intentos de obtener imagen al guardar nuevos enlaces. No se descarga la biblioteca completa ni se recorre su contenido automáticamente. Puedes retirar el permiso desde los detalles de la extensión en el navegador para detener las consultas de vista previa; los enlaces y las imágenes ya guardadas permanecen locales.

Se limita cada consulta a 12 segundos, el HTML a 1 MiB y la imagen a 5 MiB. Solo se aceptan PNG, JPEG, WebP y GIF; se reduce la imagen a un máximo de 640px y se guarda en WebP. Se bloquean URL con credenciales, protocolos no web y direcciones locales habituales. Puede fallar en sitios que requieran sesión, bloqueen peticiones o generen sus metadatos con JavaScript. Nunca se reemplaza el título guardado.

Las imágenes y descripciones se guardan en IndexedDB separado de los enlaces. La caché conserva como máximo 160 vistas previas y 32 MiB, retirando primero las más antiguas al alcanzar esos límites. Las imágenes retiradas se pueden volver a obtener desde el menú. No se incluyen en el respaldo JSON; los títulos, notas y enlaces sí mantienen el formato de respaldo existente. Cambiar el destino o borrar un enlace no envía información al sitio remoto.

Los respaldos JSON contienen los datos de la biblioteca en texto legible; compártelos únicamente si deseas compartir su contenido. Los archivos de respaldo no forman parte del código fuente público.

La extensión funciona sin servidor local. GitHub aloja el código y paquetes de distribución; no aloja tus enlaces.
