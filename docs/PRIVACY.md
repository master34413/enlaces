# Privacidad y almacenamiento

Organum guarda organizaciones, espacios, colecciones, etiquetas y enlaces en IndexedDB dentro del perfil del navegador. No requiere cuenta, no utiliza analítica y no sincroniza la biblioteca con GitHub ni con un servidor.

La PWA y la extensión tienen orígenes distintos y bibliotecas independientes. Para migrar, exporta un respaldo JSON desde la PWA e impórtalo desde la nueva pestaña de la extensión. Desinstalar la extensión o borrar sus datos elimina la biblioteca local: exporta respaldos antes.

## Firefox y Zen · candidato de escritorio

El paquete Gecko guarda la biblioteca en el perfil donde se instala. No transmite la biblioteca, solo solicita iconos y vistas previas externas con permiso. Usa iconos incluidos en la extensión o iniciales. Al completar información con permiso, también puede obtener el icono del mismo sitio. Al guardar una pestaña, si el navegador entrega la imagen del icono, Organum puede conservarla en IndexedDB junto con el origen del sitio. Esta caché local de hasta 512 sitios es independiente de los enlaces, puede persistir tras eliminarlos y queda fuera del respaldo JSON. El permiso opcional para leer títulos y direcciones de pestañas solo se solicita al activar el guardado en lote. Abrir un enlace navega al sitio elegido. Al mover datos entre perfiles usa un respaldo JSON.

## Permisos de la extensión

**Guardar pestañas:** el permiso opcional `tabs` permite leer URL y título de las pestañas de la ventana elegida para guardarlas en lote. Se solicita al activar la función. No ejecuta scripts ni lee el contenido de esas páginas y puede retirarse desde los ajustes de la extensión.

Durante un guardado en lote se conserva localmente una solicitud con sus URL, títulos y destino para recuperar la operación si se cierra el popup. La copia de recuperación se retira al confirmar el resultado. Los recibos confirmados de IndexedDB se eliminan después de siete días al realizar nuevos guardados; si no se realizan, pueden permanecer hasta la siguiente limpieza. Las solicitudes fallidas o pendientes se conservan para recuperación. Ninguno de estos registros se envía a un servidor ni se incluye en el respaldo JSON de la biblioteca.

| Permiso | Uso |
| --- | --- |
| `activeTab` | Leer URL y título de la pestaña al invocar el panel. No se inyectan scripts ni se lee el contenido de la página. |
| `contextMenus` | Añadir «Guardar en Organum» para páginas y enlaces web. |
| `storage` | Conservar la referencia del destino recién guardado y pasar temporalmente la URL/título del menú contextual al panel de captura. Las nuevas capturas usan Organizar después en la organización activa. |
| `unlimitedStorage` | Permitir bibliotecas grandes sin el límite ordinario de cuota de la extensión. El dispositivo debe tener espacio libre y el usuario debe mantener respaldos. |

La instalación no solicita acceso a todos los sitios. No se solicita historial, cookies ni acceso al sistema de archivos. El menú contextual abre el formulario y solo guarda cuando se confirma.

Organum usa los iconos incluidos en la extensión y los disponibles en la caché local. Al consultar vistas previas con tu permiso, puede guardar el icono del mismo origen. Si falta el icono, Chromium puede solicitar `/favicon.ico` al sitio de un enlace visible sin enviar la ruta guardada como referencia. Esto puede comunicar tu dirección IP al sitio. Si el icono no está disponible, se muestra la inicial. Abrir un enlace inicia la conexión habitual con su sitio.

## Vistas previas opcionales

En Chrome, Firefox y Zen, **Actualizar vista previa** permite consultar las páginas HTTPS seleccionadas para obtener títulos, descripciones e imágenes. Organum pide acceso a los sitios elegidos. Cada sitio consultado recibe la dirección solicitada y la IP de la conexión. No se envían cookies ni referente. No se ejecuta el HTML obtenido. Si una portada está alojada en otro sitio, solo se descarga cuando hay permiso para ese sitio. Si falta, Organum muestra el dominio y permite autorizarlo por separado.

En Biblioteca local → Ajustes → Portadas de enlaces puedes autorizar las consultas automáticas a todos los sitios HTTPS. Si las activas, guardar un enlace o ver tarjetas en una colección puede contactar con el sitio y los servidores de sus imágenes, incluso para enlaces importados. Las respuestas se procesan sin ejecutar el HTML. Puedes desactivar las consultas globales o retirar el permiso en el navegador.

La captura local de la pestaña visible es opcional e independiente. Puede incluir información sensible. Al abrir el guardado rápido se puede generar una miniatura temporal antes de mostrar el panel. Solo se guarda en la caché al confirmar el enlace si falta una portada. No se realizan estas capturas en ventanas privadas. Puedes borrar la caché desde Vistas previas. Los respaldos completos incluyen los enlaces y colecciones archivados.

Se limita cada consulta a 12 segundos, el HTML a 1 MiB y la imagen a 5 MiB. Solo se aceptan PNG, JPEG, WebP, AVIF y GIF; se reduce la imagen a un máximo de 640px y se guarda en WebP. Se bloquean URL con credenciales, protocolos no web y direcciones locales habituales. Puede fallar en sitios que requieran sesión, bloqueen peticiones o generen sus metadatos con JavaScript. Si el título era el dominio, se puede completar con el título de la página.

Las imágenes y descripciones se guardan en IndexedDB separado de los enlaces. La caché conserva como máximo 3000 vistas previas y 150 MiB, retirando primero las más antiguas al alcanzar esos límites. Las imágenes retiradas se pueden volver a obtener desde el menú. No se incluyen en el respaldo JSON; los títulos, notas y enlaces sí mantienen el formato de respaldo existente. Cambiar el destino o borrar un enlace no envía información al sitio remoto.

Los respaldos JSON contienen los datos de la biblioteca en texto legible; compártelos únicamente si deseas compartir su contenido. Los archivos de respaldo no forman parte del código fuente público.

La extensión funciona sin servidor local. GitHub aloja el código y paquetes de distribución; no aloja tus enlaces.

El atajo para guardar en una colección usa `activeTab` y `scripting` para mostrar el selector solamente cuando lo invocas. El proceso de fondo mantiene una sesión temporal vinculada a la pestaña y al frame autorizado, con la URL y título del momento de captura. El selector no envía el catálogo a la página web. Las sesiones expiran tras 15 minutos y se retiran al cerrar el selector o la pestaña. Las referencias de colecciones recientes no se registran desde la navegación privada. No se captura una imagen de pantalla para este selector.
