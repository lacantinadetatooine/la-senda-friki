# Escáner del Pasaporte

En Cómic y Funko, la lectura del código y la foto de la pieza son independientes. La cámara comprueba dos lecturas consecutivas. Para una foto se prueban ambas orientaciones. Se valida el dígito de control en cualquier entrada. La ficha guarda el título aceptado y los campos habituales, sin almacenar una segunda imagen ni crear un registro de códigos.

## Referencias

- El UPC-A se representa como EAN-13 con un cero inicial. Para los prefijos UPC 889698, 849803 y 830395 se usan las siguientes cinco posiciones como posible referencia de producto. Es una heurística específica de Funko. El número de la esquina de la caja es distinto. Los nombres se derivan de las rutas públicas de [Funko](https://funko.com/csitemap_product.xml) y [Funko España](https://funko.com/csitemap_product_en_ES.xml). Pueden ser abreviados o estar en inglés. No se puede verificar la variante, acabado, exclusividad ni autenticidad. La lista es parcial y se regenera bajo demanda con `python scripts/catalogo_funko.py` desde la raíz. Revisar la diferencia antes de publicar.
- Para cómics con ISBN-13 se consulta la [API de Open Library](https://openlibrary.org/dev/docs/api/books) por el ISBN exacto. Se usa el título y el subtítulo de la edición disponible. La petición no incluye cuenta, imagen ni otros campos. El servicio recibe el ISBN y la IP. Las grapas que solo llevan un UPC de revista o ISSN quedan fuera. No se identifican portadas alternativas por el suplemento de cinco dígitos.
- El lector local usa [@zxing/library 0.21.3](https://www.npmjs.com/package/@zxing/library/v/0.21.3), licencia Apache 2.0 en `vendor/zxing-LICENSE.txt`. El módulo `vendor/zxing.mjs` se empaquetó y minificó con esbuild en formato ESM. Exporta EAN13Reader, RGBLuminanceSource, BinaryBitmap, HybridBinarizer y DecodeHintType como Reader, Source, Bitmap, Binarizer y Hint.

## Cajas Funko

Además del UPC, se aceptan cinco cifras de la referencia «Item No.» impresa en la base. El escáner intenta leer esa referencia en las imágenes importadas si faltan las barras. Se descartan números sueltos, lecturas contradictorias y códigos de barras con dígito de control inválido. El número de colección frontal solo se usa con indicios de personaje o serie. Las fichas verificadas en embalajes se guardan por separado en `fichas-funko.mjs`, para que la actualización del índice de la tienda conserve los artículos ausentes. No incluyen fotografías de usuarios.
