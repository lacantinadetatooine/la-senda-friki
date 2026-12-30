# La Senda Friki · Actualización de automatización

## Instalación en GitHub
1. Crea una rama desde main en el repositorio la-senda-friki. Descomprime el ZIP en la raíz de tu copia de esa rama y conserva las rutas, incluida la carpeta oculta .github. Si usas la interfaz web, edita el archivo .github/workflows/pipeline.yml en su ruta actual y sube los demás archivos en sus carpetas respectivas.
2. Revisa las diferencias, especialmente si has añadido fuentes desde la copia enviada. El paquete sustituye data/fuentes.json. Conserva cualquier fuente adicional. No se incluyen eventos, pendientes ni imágenes.
3. En una copia local con Python 3.12 ejecuta desde la raíz los comandos siguientes antes de integrar la rama.

```sh
python -m pip install -r requirements.txt
python -m unittest discover -s tests -v
python scripts/validar_eventos.py
python scripts/parser_salones.py
```

4. Integra la rama cuando estés conforme. En Actions el flujo semanal conserva la escritura automática. Run workflow sobre main puede cambiar estados, registros y pendientes y subirlos al repositorio. Revisa el resumen y las advertencias. Para volver atrás revierte la integración y, si procede, los commits automáticos posteriores.

## Ilustraciones de la agenda
Cada evento usa el SVG local de su categoría en `ui/` (manga, comic, gaming o cultura).
Las altas solo necesitan la categoría para elegir la ilustración. El flujo semanal
no descarga carteles de las webs de los organizadores.

## Criterios y límites
- España y Andorra. Prioriza convenciones de alcance regional o nacional. Merkachusta y festivales de brujas de Barcelona se buscan como posibles excepciones. Confirma nombre, localidad, fecha y organizador antes de publicar. Las búsquedas pueden devolver resultados extranjeros o antiguos. Andorra tiene consultas RSS, todavía sin fuente oficial fija.
- En data/fuentes.json añade fuentes verificadas a eventos_anuales_fijos con la estructura de las existentes. Usa URL HTTPS y un identificador estable. Las consultas permiten {anio} y {siguiente}.
- El parser falla si ninguna fuente responde correctamente. Las propuestas se renuevan en logs/ultimo_parser.json. Las noticias y títulos detectados se acumulan en data/pendientes.json. Para aprobar una propuesta contrástala con el organizador y edita data/eventos.json. Mantén el id al corregir una fecha y usa uno nuevo para otra edición.
- El verificador mantiene la comprobación por texto y la degradación tras dos verificaciones negativas. Los cambios de estado estructurados detectados con las mismas fechas generan avisos en Actions. Las páginas dinámicas, cambios de fecha y cancelaciones pueden escapar a la detección. Usa estadoBloqueado para proteger una verificación manual.
- Sin claves ni proveedores de pago nuevos. Conserva GitHub Pages y el ejecutor estándar de GitHub Actions. Mantén el repositorio público y no habilites gasto de pago. Nunca subas fotos o datos de usuarios al repositorio.
