# Cuentas y pasaporte

La agenda usa el cliente de Supabase 2.121.0 para iniciar sesión. La configuración pública solo incluye la URL y una clave publicable. Nunca se deben añadir claves secretas, contraseñas, direcciones personales o códigos de invitación al repositorio.

Las migraciones se aplican una vez, en orden, sobre un proyecto vacío. Las tablas de lsf_privado no tienen permisos directos para el navegador. Las funciones de la API obtienen la identidad desde la sesión autenticada. Las operaciones de acceso comprueban titular, vigencia y revocación en el servidor. Ejecutar supabase/pruebas.sql en un entorno de prueba con privilegios administrativos. Las dos transacciones se revierten al terminar.

## Acceso

Configurar la URL principal y la URL de retorno de autenticación con la dirección completa de pasaporte.html en HTTPS. Abrir la confirmación y la recuperación en el navegador que las solicitó. El inicio de sesión con Google se muestra cuando el proveedor está habilitado en Supabase. Configurar el identificador de cliente y el secreto de Google allí. Para admitir correos ajenos al equipo, configurar el envío de correo de autenticación y revisar sus límites. Los avisos y el resumen semanal solo guardan preferencias, sin enviar mensajes.

El alta normal crea una cuenta gratuita. Los permisos de pago deben proceder de un sistema de cobros verificado en el servidor. No hay cobros en esta versión. Los accesos de prueba duran 180 días y no se renuevan automáticamente. Las invitaciones solo se preparan en el servidor. El permiso de prueba se comprueba por dirección verificada reservada o mediante un código de un solo uso.

## Imágenes

Cada cuenta con acceso puede guardar hasta 30 piezas en esta beta. La cámara y el selector de archivos solo se abren al pulsar su botón. El cliente reduce cada imagen y la vuelve a codificar en JPEG sin copiar los metadatos de origen. Se guarda con la ficha en la base privada. No hay contenedor de archivos público. Las imágenes se solicitan por separado. Revisar uso y transferencia antes de ampliar la beta. Borrar la colección sigue disponible al vencer el acceso.
