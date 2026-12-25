# Reconocimiento local de Star Wars Unlimited

El navegador compara la ilustración central de la cara de unidad de las cartas
de líder con 36 referencias del set SEC (Secrets of Power). Si no hay suficiente
evidencia se lee el texto. Una coincidencia de nombre por sí sola puede sugerir
la saga, pero no determina el ilustrador. Los datos se pueden editar antes de
guardar. No se envían fotos ni consultas a proveedores de cartas.

## Fuentes de las referencias

- [SWU-DB, SEC](https://api.swu-db.com/cards/sec). Para cada líder de variante
  Normal o Showcase se usan Number, Name, Artist y la imagen indicada por BackArt.
  Los números identifican referencias gráficas. Una impresión que reutilice la
  ilustración puede tener otro número. El pasaporte no infiere rareza o valor.
- El archivo de nombres recoge líderes y unidades únicas de los conjuntos SOR,
  SHD, TWI, JTL, LOF, SEC, IBH, LAW y ASH de la misma API. Se excluyen nombres
  cortos o de una palabra y los que empiezan por «The » o «A ». La cobertura
  es parcial y no incluye todas las traducciones.
- Los datos son estáticos. Las actualizaciones del radar de eventos no los modifican.

## Preparación

Para generar cada patrón se aplica la función puntos del módulo ilustraciones.mjs
a la imagen de referencia, con ancho 300 y patron activo. Se codifican los bytes
del Uint16Array en base64, en orden little-endian. Cada registro guarda dos
coordenadas y 256 bits de características ORB. Solo se incluyen los datos
numéricos y los créditos, sin fotos. Para actualizar el catálogo hay que probar
juntas las variantes, incluidas las que comparten nombre y subtítulo.

Se utiliza jsfeat 0.0.8, licencia MIT en vendor/jsfeat-LICENSE.txt. Para reconstruir
vendor/jsfeat.mjs desde el paquete npm se concatenan los módulos de src
jsfeat, jsfeat_struct, jsfeat_cache, jsfeat_math, jsfeat_imgproc, jsfeat_yape06
y jsfeat_orb, se añade la exportación por defecto de jsfeat y se minimiza
el resultado con esbuild en formato esm.

## Subtítulos y portadas

El índice local de subtítulos en inglés agrupa las cartas por subtítulo normalizado en los nueve conjuntos anteriores. Se incluyen líderes y unidades con al menos tres palabras y trece caracteres en el subtítulo, si este corresponde a un único nombre. La firma solo se propone si coincide el crédito de todas las variantes consultadas. Así se distingue «Clinging to Hope» de «Forming a Coalition» sin extrapolar el artista de un personaje a todas sus cartas.

El archivo de referencias adicionales usa el mismo procedimiento de extracción de puntos. Se comparan las caras frontales SEC 103 y 367 de SWU-DB, y dos ilustraciones de cubierta de Batman, La broma asesina. Las fuentes de las cubiertas son [Penguin Random House](https://images.penguinrandomhouse.com/cover/9781401216672) y [Akira Cómics](https://www.akiracomics.com/products/64536-batman-la-broma-asesina-edicion-black-label-cartone.html). Las coincidencias de la misma obra y crédito se agrupan antes de comprobar ambigüedades. Reconocer la ilustración del cómic sugiere el título en castellano, sin deducir editorial, idioma, ISBN ni la firma deseada.
