# Escáner del Pasaporte

En Cómic y Funko, el botón de escaneo permite leer el código sin cambiar la foto de la pieza. En una foto de contraportada o de la base se buscan las barras antes de leer el texto. Para identificar una edición por código, solo se envía el ISBN a los catálogos de libros. La búsqueda en internet por título requiere pulsar el botón correspondiente. El lector comprueba los dígitos de control y filtra los códigos según el tipo de pieza. Los cómics conservan también la referencia, la editorial, el formato, la fecha, la paginación y los créditos que estén disponibles.

La cámara intenta leer con `BarcodeDetector` y recurre a ZXing cuando el navegador no consigue una lectura. Confirma el código si se repite dos veces en 2,5 segundos, aunque haya fotogramas borrosos entre medias. Si el lector nativo detecta dos códigos distintos compatibles con la pieza, descarta ese fotograma.

En las fotos, ZXing prueba la imagen completa y nueve zonas solapadas en dos orientaciones, con un límite de tiempo y de ocho megapíxeles por intento. Se acepta una lectura sin contradicciones o la que más se repite. En caso de empate, hay que acercar la etiqueta o introducir el código a mano.

## Referencias

- El UPC-A se representa como EAN-13 con un cero inicial. Para los prefijos UPC 889698, 849803 y 830395 se usan las siguientes cinco posiciones como posible referencia de producto. Es una heurística específica de Funko. El número de la esquina de la caja es distinto. Los nombres se derivan de las rutas públicas de [Funko](https://funko.com/csitemap_product.xml) y [Funko España](https://funko.com/csitemap_product_en_ES.xml). Pueden ser abreviados o estar en inglés. No se puede verificar la variante, acabado, exclusividad ni autenticidad. La lista es parcial y se regenera bajo demanda con `python scripts/catalogo_funko.py` desde la raíz. Revisar la diferencia antes de publicar.
- El lector local usa [@zxing/library 0.21.3](https://www.npmjs.com/package/@zxing/library/v/0.21.3), licencia Apache 2.0 en `vendor/zxing-LICENSE.txt`. Para regenerar el módulo, instalar esa versión y esbuild 0.28.2, y ejecutar `node scripts/compilar_escaner.cjs`. El script corrige la tabla de paridad, la devolución de las cifras y la combinación de metadatos de los suplementos EAN-2 y EAN-5.

## Cómics

El índice inicial de `fichas-comic.mjs` incluye 15 tomos de Planeta Cómic, 7 recopilatorios estadounidenses de Marvel y 35 ediciones de grapas de la distribuidora [PRH Comics](https://prhcomics.com/). La cobertura de créditos es parcial. Cada entrada incluye un enlace de consulta. Los dos ciclos de Doctora Aphra en español tienen numeración propia. El [nº 6 del segundo ciclo](https://www.planetadelibros.com/libro-star-wars-doctora-aphra-n-06/386553) se identifica por el ISBN del tomo físico, distinto del electrónico. Se han contrastado los nombres impresos en su cubierta con los créditos de la serie. Las portadas proceden de Planeta y Casa del Libro. Para añadir otra, guardar el ISBN y el título de la ficha con los descriptores de `puntos(imagen, 300, true)` en `portadas-comic.json` en base64, sin incluir la imagen. Se comparan localmente. Los apellidos solo proponen resultados para elegir.

La comprobación de ISBN-10 admite X y convierte a ISBN-13. Para referencias fuera del índice se consultan [Open Library](https://openlibrary.org/dev/docs/api/books) y, si falta información, [Google Books](https://developers.google.com/books/docs/v1/using). La búsqueda por texto es explícita. Los proveedores reciben la consulta y la dirección IP. Los créditos sin función se muestran como autoría. Al guardar, la función privada conserva la ficha de edición en la columna opcional `comic`. La firma deseada es independiente de los créditos y del estado de firma.

Para grapas se normaliza el UPC-A con un cero inicial y se conserva el suplemento. En revistas con prefijo 977 se admiten dos o cinco cifras adicionales. Un UPC sin suplemento muestra ediciones compatibles, nunca se selecciona la primera automáticamente. No se usa un suplemento de precio de un ISBN para identificar otro ejemplar. Un código sin ficha local puede completarse a mano.

## Cajas Funko

Además del UPC, se aceptan cinco cifras de la referencia «Item No.» impresa en la base. El escáner intenta leer esa referencia en las imágenes importadas si faltan las barras. Se descartan números sueltos, lecturas contradictorias y códigos de barras con dígito de control inválido. El número de colección frontal solo se usa con indicios de personaje o serie. Las fichas verificadas en embalajes se guardan por separado en `fichas-funko.mjs`, para que la actualización del índice de la tienda conserve los artículos ausentes. No incluyen fotografías de usuarios.

## Galería por nombre

La consulta del Pasaporte usa índices locales de nombres. Carga las imágenes de los distribuidores sin guardar copias en el repositorio. Para Magic consulta Scryfall por edición y número. En Pokémon consulta el detalle en TCGdex al seleccionar. Si la carta tiene varios acabados con el mismo dibujo se preselecciona el normal cuando existe y se puede cambiar en las variantes de la ficha. Para los cómics el botón «Buscar en internet» comparte el texto de la consulta con Open Library y Google Books. Los tomos y grapas de Marvel con referencia verificada usan las portadas de Penguin Random House.

- Regenerar el índice de nombres en inglés y rutas de imagen con `python scripts/indice_pokemon.py` a partir de [TCGdex](https://api.tcgdex.net/v2/en/cards).
- Actualizar los enlaces y miniaturas de la [tienda Funko](https://funko.com/fandoms/) con `python scripts/imagenes_funko.py`. Se mantienen referencias anteriores, incluso si han salido de la tienda. Para completar números de caja y fichas del archivo usar, por ejemplo, `python scripts/fichas_funko.py sandtrooper jabba-the-hutt`. Los nombres sin fotografía siguen disponibles desde funko.json.
- La migración 202612270002 añade la referencia de cinco cifras a la pieza privada. Es independiente del número de caja. La foto propia, si existe, tiene prioridad en la colección de Funkos.

## Catálogo español del Pasaporte

La galería de cómics se abre en modo múltiple al añadir piezas. El modo individual permite editar la ficha antes de guardar. Al editar una pieza existente solo se puede sustituir su edición. El equipo creativo es independiente de las firmas. La primera firma se guarda en los campos comunes de la pieza y las adicionales en `comic.otrasFirmas`. Todos los lotes se crean sin firmar.

El índice bibliográfico local `catalogo-es.mjs` contiene una instantánea, sin copias de las portadas. Cada fila guarda referencia estable, código verificado cuando está disponible, título, editorial, obra, fecha, formato, créditos, ruta de portada, ruta de la ficha y páginas. Los prefijos identifican el origen.

- **p** · [Planeta Cómic](https://www.planetadelibros.com/libros?editoriales=54), 269 páginas de catálogo y las fichas de [Star Wars Novelas](https://www.planetadelibros.com/coleccion-star-wars-novelas/0NOVELAS.W). Se conserva el identificador de Planeta. Las portadas alternativas de Casa del Libro se buscan por ISBN.
- **m** · [Panini](https://www.milcomics.com/f/comic-editorial-panini-778) y [Norma](https://www.milcomics.com/f/comics-norma-editorial-795) en MilCómics, con búsquedas específicas de Civil War y la línea Absolute. Se conserva el identificador de producto. Cobertura parcial. Los EAN de revistas se guardan con su suplemento cuando figura en la ficha.
- **y** · [Yermo Ediciones](https://www.yermoediciones.com/), catálogo público de la tienda y créditos desglosados cuando la ficha los especifica.

Las fichas verificadas de Aphra tienen prioridad. Un título sin ISBN se puede recuperar por referencia, sin almacenar una URL arbitraria en la pieza. La falta de créditos se puede completar manualmente o consultar por ISBN en Open Library y Google Books. Un nombre en la ficha de la editorial sin función específica se presenta como autoría.

## Grapas y firmas

Se han completado fichas individuales de MilCómics (incluidas las de ECC Ediciones) con su campo «Autor», fecha y encuadernación. Los créditos identificados como «Varios autores» se omiten. No se asigna un equipo a una serie entera por compartir el EAN. Para reproducir la consulta de una referencia m, la URL de la edición es https://www.milcomics.com/ seguida de la ruta de la columna 10. Se comprueba cada edición con el suplemento de cinco dígitos o su ISBN. Cuando no se conoce el rol se indica «Autoría».

Se han contrastado los casos siguientes.

- [Excepcional Patrulla-X 01](https://www.milcomics.com/comic-marvel/excepcional-patrulla-x-01-162712.html) y [créditos de la edición española](https://fichas.universomarvel.com/esp/exceppxp101.html).
- [Trinity. Hija de Wonder Woman 01](https://www.milcomics.com/comic-wonder-woman/trinity-hija-de-wonder-woman-01-167531.html) y [equipo del número original](https://www.midtowncomics.com/p/2432702-trinity-daughter-of-wonder-woman-1-cover-d-variant-lucas-meyer-card-stock-cover-dc-all-in/).
- Los 4 Fantásticos [07 (189)](https://fichas.universomarvel.com/esp/n4fp1189.html) y [08 (190)](https://fichas.universomarvel.com/esp/n4fp1190.html). Los ejemplares con portada Disney conservan su propio ISBN.
- [Especial Trajes de Baño de Marvel Rivals](https://fichas.universomarvel.com/esp/mesptbmarvelrivalsp.html) y [guion original](https://www.midtowncomics.com/p/2441622-marvel-swimsuit-special-friends-foes-rivals-1-one-shot-cover-e-variant-pablo-villalobos-cover/). Los dibujos interiores colectivos no están desglosados.

Al recuperar una colección, el Pasaporte completa en memoria los créditos del catálogo por código exacto o por referencia de producto. Mantiene los nombres y funciones añadidos manualmente. El indicador creditosEditados evita reponer créditos eliminados por el usuario. Las firmas se guardan por separado y nunca se deducen de los créditos.

## Exclusivas de San Diego Comic-Con Málaga 2026

Las referencias `x-sdcc26-…` identifican las ediciones del evento. El número de una grapa o el ISBN del tomo ordinario no identifica su variante. La procedencia de la edición tampoco indica que el usuario haya asistido o conseguido una firma.

- **La sombra de Maul 001**. La [foto de la grapa española](https://es.wallapop.com/item/comic-maul-comic-con-malaga-reservado-1323862037) coincide con el anuncio de Planeta Cómic y lleva el sello de Málaga. Los créditos corresponden al [número original de Marvel](https://www.marvel.com/comics/issue/132979/star_wars_shadow_of_maul_2026_1). La [portada de Björn Barends](https://shopfanexpo.com/products/star-wars-shadow-of-maul-1-ratio-variant-1-25) se identifica como ilustración sin sello si falla la foto. El [tomo de Planeta](https://www.planetadelibros.com/libro-star-wars-la-sombra-de-maul-comic/457897) es otra edición.
- **Moztros**. [Street Fighter vs. el Universo Valiant](https://www.whakoom.com/ediciones/698892/street_fighter_vs_el_universo_valiant_-_san_diego_comic_con_malaga_2026) y [El Zorro, variante 1.3](https://www.whakoom.com/ediciones/695023/el_zorro_portadas_variantes_metropoli_comic_con) se han contrastado con el anuncio de la convención. La última está agrupada bajo Metrópoli en Whakoom, pero su cubierta lleva el sello de Málaga. El [tomo de El Zorro](https://moztros.com/producto/el-zorro-la-era-oscura/) tiene su propia ficha.
- Las tres [exclusivas de Panini](https://www.whakoom.com/batman_1/lists/sdccm_2026_exclusives_169844) llevan los ISBN impresos en las portadas. El [especial de Dolmen](https://www.whakoom.com/ediciones/698074/dolmen_especial_sdcc_malaga_2026) permite añadir créditos manualmente.

## Norma Editorial y firmas en antologías

Se han revisado las 1.559 fichas agrupadas bajo Norma Editorial en el catálogo español. El campo «Autor» de la ficha individual de MilCómics se ha contrastado y ampliado con fichas de [Norma Editorial](https://www.normaeditorial.com/) y [Norma Cómics](https://www.normacomics.com/). La comparación usa el ISBN de esa edición o, si no consta, la referencia del artículo y la portada del tomo concreto. Hay seudónimos, apellidos y equipos parciales. «Autoría» indica que la fuente no desglosa las funciones. Los rótulos genéricos como «Varios autores» no sirven para pedir una firma.

- [Helen de Wyndhorn](https://www.normaeditorial.com/ficha/comic-americano/helen-de-wyndhorn), ISBN 9788467975512. Tom King, Bilquis Evely y Matheus Lopes.
- [BCN Noire](https://www.tebeosfera.com/numeros/bcn_noire_2018_norma.html) y [Tales from the End of the World](https://www.tebeosfera.com/numeros/tales_from_the_end_of_the_world_2013_norma.html). Se agrupan las funciones de una misma persona. Ambas incluyen a Natacha Bustos.
- [JSA. El retorno de Hawkman](https://www.tebeosfera.com/numeros/jsa_2004_norma_5.html), [Riverdale](https://archiecomics.com/riverdaleoneshotpreorder/) y [Vinyetari](https://www.ara.cat/cultura/ara-ofereix-llibre-millors-historietes-premi-ara-comic-catala-convocat-pel-diari_1_4014323.html) cuentan con información adicional de las fichas del número, la editorial original o el organizador del premio.

El selector permite filtrar por nombre o función a partir de diez créditos. Cuando el catálogo tiene más de 32, la pieza guarda la referencia de la edición, los créditos personales y los nombres descartados explícitamente. Al abrir la colección se reconstruye el equipo con el catálogo local. Las firmas se guardan aparte.
