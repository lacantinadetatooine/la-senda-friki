# Cuentas y pasaporte

La agenda usa el cliente de Supabase 2.121.0 para iniciar sesión. La configuración pública solo incluye la URL y una clave publicable. Nunca se deben añadir claves secretas, contraseñas, direcciones personales o códigos de invitación al repositorio.

Las migraciones se aplican una vez, en orden, sobre un proyecto vacío. Las tablas de lsf_privado no tienen permisos directos para el navegador. Las funciones de la API obtienen la identidad desde la sesión autenticada. Las operaciones de acceso comprueban titular, vigencia y revocación en el servidor. Ejecutar supabase/pruebas.sql en un entorno de prueba con privilegios administrativos. Las dos transacciones se revierten al terminar.

## Acceso

Configurar la URL principal y la URL de retorno de autenticación con la dirección completa de pasaporte.html en HTTPS. Abrir la confirmación y la recuperación en el navegador que las solicitó. El inicio de sesión con Google se muestra cuando el proveedor está habilitado en Supabase. Configurar el identificador de cliente y el secreto de Google allí. Para admitir correos ajenos al equipo, configurar el envío de correo de autenticación y revisar sus límites. Los avisos y el resumen semanal solo guardan preferencias, sin enviar mensajes.

El alta normal crea una cuenta gratuita. Los permisos de pago deben proceder de un sistema de cobros verificado en el servidor. No hay cobros en esta versión. Los accesos de prueba duran 180 días y no se renuevan automáticamente. Las invitaciones solo se preparan en el servidor. El permiso de prueba se comprueba por dirección verificada reservada o mediante un código de un solo uso.

## Imágenes

Tras aplicar la migración 202612270003, las cuentas con acceso pueden guardar cartas y cómics sin límite de cantidad. El tope de 30 se aplica solo a Funkos. La acción guardar_comics guarda juntas las ediciones de la galería y omite las ya registradas en esa cuenta. La cámara y el selector de archivos solo se abren al pulsar su botón. El cliente reduce cada imagen y la vuelve a codificar en JPEG sin copiar los metadatos de origen. Se guarda con la ficha en la base privada. No hay contenedor de archivos público. Las imágenes se solicitan por separado. Revisar uso y transferencia antes de ampliar la beta. Borrar la colección sigue disponible al vencer el acceso.

## Firmas y mochila

La función lsf_firmas comprueba el acceso en cada consulta y al marcar una pieza. El catálogo privado se carga por separado del avance público. En esta versión la revisión del catálogo es manual. Comprobar edición, fechas, bajas y fuentes antes de renovar los perfiles. Las pruebas de permisos de supabase/pruebas_firmas.sql se revierten al terminar.

El navegador compara los textos de cada pieza con los créditos de la edición y omite las fotos del cruce. Una firma solicitada por nombre tiene prioridad sobre la obra. El cambio de evento o el registro de la firma desmarcan la pieza preparada. Ejecutar `node --test tests/coincidencias.test.mjs` para comprobar los criterios de coincidencia con ejemplos ficticios.
