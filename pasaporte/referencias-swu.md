# Fotos propias en el Pasaporte

Desde la versión 46 la búsqueda se hace por texto, código escrito o enlace.
El catálogo aporta los datos de las ediciones. La única foto que se muestra
es la que aporta el usuario. Al guardar se reduce en el dispositivo y se
conserva por ejemplar, independientemente de la referencia elegida.

El resto de este documento describe las fuentes del catálogo y el antiguo
lector. La interfaz ya no usa el escáner, el OCR ni la comparación visual.

## Reconocimiento local de Star Wars Unlimited (histórico)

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

## Catálogo de texto y variantes de usuario

El lector descarga `cartas.json` desde la web al necesitar el índice. La foto se
analiza en el navegador. El guardado de la miniatura en el pasaporte sigue siendo
independiente. El selector Normal o Especial es opcional, editable y ajeno al OCR.
La versión queda sin indicar en las cartas anteriores. La migración
`202612250001_variante_carta.sql` añade el campo privado y conserva la selección
si un cliente antiguo edita la misma carta.

Para regenerar el índice, ejecutar `python scripts/catalogo_cartas.py DIRECTORIO`
con estos archivos en el directorio de entrada.

* Cada uno de los nueve conjuntos indicados arriba e IC27 como `sor.json`,
  `ic27.json`, etc. de [SWU-DB](https://api.swu-db.com/cards/ic27).
* `pk.tar.gz` del [repositorio Pokémon TCG Data](https://github.com/PokemonTCG/pokemon-tcg-data).
  Solo se incluyen cartas Pokémon, con nombres y ataques del catálogo inglés.
* `op.json` de [OPTCG API](https://www.optcgapi.com/api/allSetCards/).
  El código de One Piece permite sugerir un nombre, sin inferir un artista.

Las columnas guardan el conjunto o denominador, número, nombre, crédito,
pistas y PS. Hay varias referencias por personaje y ediciones sin cobertura.
Los patrones visuales adicionales de `referencias-20.json` usan IC27 116,
XY8 63 y 159 de [Pokémon TCG](https://images.pokemontcg.io/xy8/63.png)
y portadas de Penguin Random House con ISBN 9781401294052, 9781401207526,
9781401245252 y 9781401208417. El reconocimiento visual y la lectura del texto
son vías alternativas. La selección de la zona del título conserva la imagen completa.

## Lector 21 del Pasaporte

La comparación se ejecuta en el navegador. Los catálogos se descargan del
propio sitio cuando se necesitan. Las imágenes de cámara y los textos leídos
no se envían a los proveedores. La búsqueda manual también es local.

- `artistas.json` contiene 3.969 impresiones de One Piece con nombres y
  créditos de [Limitless](https://onepiece.limitlesstcg.com/cards/OP01?display=full).
  Se mantienen los nombres de OPTCG API cuando coinciden. El identificador de
  la imagen, sin el sufijo de idioma, distingue las ilustraciones alternativas.
  Hay 3.009 créditos y 960 entradas sin artista en esta copia. Un código como
  OP01-025 puede corresponder a varias ilustraciones.
- El apartado `sw` usa 7.672 filas con título en castellano de
  [Team Zura](https://github.com/Team-Zura/swu-cards-json) y la referencia
  IC27 102 de [SWU-DB](https://api.swu-db.com/cards/ic27). Las columnas son
  colección, número, título, artista y subtítulo. El catálogo anterior conserva
  los nombres en inglés. Un crédito vacío o ambiguo deja libre la firma.
- `huellas.json` enumera identificadores y número de puntos. En ese mismo
  orden, cada punto de `huellas.bin` ocupa 36 bytes en little-endian, con dos
  coordenadas de 16 bits y 32 bytes de descriptor. Las referencias provienen de
  [ImagesOnePieceTCG](https://github.com/bountycards/ImagesOnePieceTCG),
  OPTCG API y SWU-DB (ASH 153, LOF 010 y 1014 en cara de unidad e IC27 102).
  El índice cubre 2.118 ilustraciones de One Piece, además de esas cuatro de
  Unlimited. El resto de los patrones se mantiene en los archivos anteriores.
- Para reproducir las huellas se toman los primeros 72 resultados de
  `puntos(imagen, 300, true)` en Chromium. Se descartan los detalles comunes
  a siete o más puntos del lote, contando el propio punto, a tres píxeles
  o menos por eje y distancia de Hamming inferior a 62. Se excluyen las
  imágenes con menos de diez puntos restantes. Así se reduce el efecto de
  marcos y marcas de agua repetidas. La coincidencia final requiere puntos
  distribuidos en la ilustración y ventaja sobre la segunda candidata.

Los índices son instantáneas de cobertura parcial. El reconocimiento de la
ilustración no cambia la selección personal de carta normal o especial.
Para repetir la lectura de una pieza guardada se abre su ficha y se pulsa
«Volver a leer la foto». Hay que guardar los cambios para conservarlos.

## Lector 22 y cartas de líder de One Piece

Se han contrastado las variantes de [OP03-001](https://onepiece.limitlesstcg.com/cards/OP03-001?v=2),
[ST13-001](https://onepiece.limitlesstcg.com/cards/ST13-001),
[ST13-002](https://onepiece.limitlesstcg.com/cards/ST13-002) y
[ST13-003](https://onepiece.limitlesstcg.com/cards/ST13-003) en Limitless.
El índice suma ocho fichas de impresión y cinco huellas visuales. Los sufijos
de las imágenes corresponden a este proveedor y pueden variar entre fuentes.

- Se eliminan los márgenes blancos centrados para el análisis. Se conserva
  la foto elegida. El lector gira la banda derecha para leer los créditos.
- Un código identifica una carta que puede tener varias ilustraciones.
  Una marca lateral con aspecto de alias que no se ha podido verificar se
  ofrece como firma opcional y no se atribuye al artista del catálogo.
- El campo `lideres` contiene pistas en inglés para 132 referencias. Son
  fragmentos de cinco palabras que en la muestra de líderes de Limitless
  aparecen bajo un solo código. Se conserva uno de cada dos fragmentos
  distintivos si había al menos cuatro. Se exigen dos coincidencias separadas
  y una única referencia. Esta vía permite recuperar nombres cuando falla el
  pie de la foto y no identifica por sí sola el ilustrador.

## Ediciones y créditos del lector 23

Las consultas se resuelven en el navegador. El botón «Completar por título»
también funciona sin foto. Si coinciden varios registros, se proponen los datos
que tienen en común. La versión normal o especial sigue siendo una elección
del usuario, independiente de la colección. La firma de interés se puede editar.

- Magic usa nombres, traducciones al español, ilustradores, colecciones y
  números de cartas físicas de [MTGJSON AllPrintings](https://mtgjson.com/downloads/all-files/).
  Para regenerar el índice local se necesita Python con ijson y el fichero
  AllPrintings.json.gz. Desde la raíz, ejecutar
  `python scripts/catalogo_magic.py AllPrintings.json.gz`.
  La consulta por código acepta, por ejemplo, TMT 0029. Las cuatro huellas
  iniciales proceden de las referencias españolas de [Scryfall](https://scryfall.com/sets/tmt)
  TMT 16, 29, 196 y 227. La búsqueda por texto cubre muchas más impresiones.
- En Star Wars Unlimited se incorporan los nombres de colección de
  [SWU-DB](https://api.swu-db.com/sets). Para IC27 se aprovechan traducciones
  de otras ediciones cuando el nombre y subtítulo ingleses tienen una única
  correspondencia en español. Se conserva el crédito de la impresión IC27.
  Los patrones de JTL 091 e IC27 069 se toman del dibujo inferior de los
  eventos. IC27 093 comparte arte con SOR 120. Se guarda una sola huella y
  se intenta leer la colección en el pie antes de ofrecer las alternativas.
- One Piece añade los nombres de colecciones y seis huellas de
  [OP18-065](https://onepiece.limitlesstcg.com/cards/OP18-065) y
  [OP18-084](https://onepiece.limitlesstcg.com/cards/OP18-084) de Limitless.
  El catálogo no incluye las fotografías de prueba ni imágenes de las cartas.

### [Licencia de MTGJSON](https://mtgjson.com/license/)

Copyright © 2018 – Present, Zach Halpern

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is furnished
to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.

## Enlaces y versiones oficiales de Star Wars Unlimited

El selector admite enlaces públicos de la forma
`https://www.starwarsunlimited.com/es/card/<id>?printing=<impresión>&locale=es`.
El navegador contrasta ambos identificadores con el índice local. Descarta los
filtros y los demás parámetros del enlace. Si la impresión no existe o no
pertenece a la carta, no sustituye la ficha por otra versión. En un enlace sin
impresión se muestran las alternativas de esa carta.

- El fichero `swu.json` guarda metadatos de la base de datos de cartas de
  [Star Wars Unlimited](https://www.starwarsunlimited.com/es/). Para actualizar
  el índice, ejecutar `python scripts/catalogo_swu.py --cache /tmp/swu-nueva`
  con una carpeta nueva. Las páginas ya descargadas en esa carpeta se reutilizan
  si se interrumpe una actualización. Revisar el resultado y ejecutar las
  pruebas antes de publicar. Las altas posteriores requieren actualizar el índice.
- Se muestran imágenes de `cdn.svc.asmodee.net/production-payload-swu/card_medias/`
  sin enviar el enlace pegado, la foto ni la sesión de Pasaporte. En líderes se
  utiliza la cara de unidad. Si la imagen no carga, el código, título, edición
  y crédito disponible siguen siendo utilizables.
- La columna privada `piezas.swu` contiene exclusivamente el identificador de
  la impresión. Aplicar `supabase/migrations/202612260001_referencia_swu.sql`
  antes de desplegar el cliente. Los clientes anteriores conservan la referencia
  al actualizar una carta sin enviar el campo. Una selección oficial sustituye
  la miniatura al guardar. Si se cierra el selector sin elegir, sigue disponible
  la opción habitual de guardar la foto propia.
- Las 54 referencias de líderes de [Mundos de origen](https://api.swu-db.com/cards/hmw)
  utilizan la cara BackArt. Cuando dos patrones coinciden con la misma
  colección, título, subtítulo y crédito, se agrupan al comprobar el margen de
  confianza. El usuario elige el marco. Se incorporaron los 954 registros HMW
  de SWU-DB a la tabla de nombres, con los títulos en español disponibles.
- Se contrastan los créditos por impresión con el catálogo de ilustradores.
  En HMW 012 y 284 se lee Aitor Prieto. En HMW 794 se lee Marc Escachx en el
  anverso, aunque los metadatos de la web repiten el nombre de la normal.
  En HMW 004, 276 y 786 se toma la cara de La Estrella de la Muerte, con
  Stephen Zavala en las dos primeras y Andre Mealha en la última.

## Reconocimiento y miniaturas del Pasaporte 29

Se añaden 1.636 huellas de One Piece a partir de las imágenes de Bandai.
Para las referencias de `artistas.json` ausentes del índice anterior, se
consulta `https://en.onepiece-cardgame.com/images/cardlist/card/{id}.png`
y, si falta el archivo, el mismo directorio en `asia-en.onepiece-cardgame.com`.
Se toman hasta 48 puntos de `puntos(imagen, 300, true)` en Chromium,
con el mismo formato binario y un mínimo de diez puntos. El índice resultante
cubre 3.955 de las 3.977 referencias de One Piece registradas. Las 22 que
faltan corresponden a ilustraciones alternativas. Las imágenes se mantienen
en los servidores de origen.

El lector conserva el código de la ilustración hasta consultar la edición.
Por ejemplo, OP18-049 de Misa Matoki tiene un dibujo distinto al de
OP18-049_p1 de Sunohara. El dibujo por sí solo no confirma el acabado.
Si la edición es dudosa, se puede escoger en el selector.

Cuando se carga la imagen de catálogo de una nueva carta sin firmar y
se guarda la referencia, la foto capturada no se sube. Al mostrar una
pieza antigua, la foto guardada sigue disponible para comparar o si falla
la imagen externa. Se da prioridad a la foto propia si está firmada.
La comprobación de duplicados consulta la lista de la cuenta sin descargar
sus fotos. Una segunda copia requiere confirmación.
