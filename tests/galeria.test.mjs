import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { cartas, figura, coincidencia } from "../pasaporte/galeria.mjs";
import { imagenComic } from "../pasaporte/comics.mjs";
import { indiceMagic } from "../pasaporte/magic.mjs";
import { indiceSWU } from "../pasaporte/swu.mjs";

const leer = (nombre) =>
  JSON.parse(
    readFileSync(new URL("../pasaporte/" + nombre + ".json", import.meta.url)),
  );
test("La galería conserva las impresiones y sus diferentes artistas", () => {
  const sw = indiceSWU(leer("swu"));
  const lista = cartas("poggle el menor", { sw }).filter(
    (f) => f.set === "HMW",
  );
  assert.equal(new Set(lista.map((f) => f.ref)).size, 3);
  assert.equal(lista[1].version, "Hyperspace");
  assert.equal(lista[1].firma, "Aitor Prieto");
  assert.notEqual(lista[1].foto, lista[2].foto);
});
test("La búsqueda de One Piece separa los dos dibujos de Bentham", () => {
  const op = leer("artistas"),
    precios = leer("precios");
  const fichas = cartas("Mr 2 Bon Kurei", { op, precios }).filter(
    (f) => f.codigo === "OP18-049",
  );
  assert.deepEqual(
    fichas.map((f) => f.firma),
    ["Misa Matoki", "Sunohara"],
  );
  assert.notEqual(fichas[0].foto, fichas[1].foto);
});
test("El índice busca fragmentos, acentos, traducciones y códigos", () => {
  const magic = indiceMagic({
    sets: { TLE: "Avatar", TMT: "Turtles" },
    cartas: [
      ["Koala-Sheep", [["", "TLE", "80", "Dee Nguyen"]]],
      [
        "Leonardo, Leader in Blue",
        [["Leonardo, líder de azul", "TMT", "16", "Nicholas Gregory"]],
      ],
    ],
  });
  assert.equal(cartas("lider de azul", { magic })[0].consulta.id, "tmt/16/es");
  assert.equal(cartas("Koala", { magic })[0].consulta.id, "tle/80");
  assert.equal(cartas("TLE 0080", { magic })[0].firma, "Dee Nguyen");
  assert.ok(!coincidencia("...")("Poggle"));
  const pk = leer("pokemon");
  assert.ok(
    cartas("M Mewtwo-EX", { pk }).some(
      (f) => f.codigo === "xy8-63" && f.foto.endsWith("xy8/63/high.webp"),
    ),
  );
});
test("La imagen del cómic corresponde a la edición o a un identificador válido", () => {
  assert.match(imagenComic({ codigo: "9788411610810" }), /9788411610810/);
  assert.match(
    imagenComic({ codigo: "075960620917004021" }),
    /75960620917004021$/,
  );
  assert.equal(
    imagenComic({ google: "../enlace", cubierta: "https://example.com" }),
    "",
  );
});
test("Funko separa la referencia del catálogo y el número de la caja", () => {
  const datos = leer("figuras");
  for (const [ref, valores] of Object.entries(datos)) {
    const f = figura(ref, valores);
    assert.match(ref, /^\d{5}$/);
    assert.equal(new URL(f.foto).hostname, "funko.com");
    assert.equal(new URL(f.enlace).hostname, "funko.com");
  }
  assert.equal(
    figura("86452", datos["86452"]).titulo,
    "Pop! Sandtrooper (Deleted Scenes) · #803",
  );
  assert.equal(figura("86450", datos["86450"]).obra, "Star Wars");
});

test("El lote distingue dos tomos de Aphra nº 6 y conserva los créditos sin copiar fotos ni firmas", async () => {
  const { datosComic, claveComic } = await import("../pasaporte/comics.mjs");
  const { buscarLocal } = await import("../pasaporte/codigos.mjs");
  const tomos = buscarLocal("Aphra 6");
  assert.equal(new Set(tomos.map(claveComic)).size, 3);
  const tomo = tomos.find((f) => f.codigo === "9788411610810");
  const ficha = datosComic({
    ...tomo,
    foto: "privada",
    firma: "Alyssa Wong",
    firmada: true,
  });
  assert.equal(claveComic(tomo), claveComic(ficha));
  assert.deepEqual(ficha.creditos, tomo.creditos);
  for (const campo of ["foto", "firma", "firmada", "evento"])
    assert(!(campo in ficha));
  assert.notEqual(claveComic({ libro: "OL1M" }), claveComic({ libro: "OL2M" }));
  assert.notEqual(
    claveComic({ google: "abc123" }),
    claveComic({ google: "xyz456" }),
  );
  assert.notEqual(
    claveComic({ titulo: "Aphra", formato: "ES" }),
    claveComic({ titulo: "Aphra", formato: "EN" }),
  );
});

test("Las bases de SWU se giran en sus dos variantes y las unidades quedan de pie", () => {
  const sw = indiceSWU(leer("swu"));
  const viviendas = cartas("Viviendas de la Amnistía", { sw });
  assert.equal(viviendas.length, 2);
  assert(viviendas.every(f => f.base));
  assert(viviendas.some(f => f.version === "Hyperspace"));
  assert(!cartas("Poggle el Menor", { sw }).some(f => f.base));
});

test("El Pasaporte admite fotos propias y bloquea imágenes externas y trabajadores de OCR", () => {
  const html = readFileSync(new URL("../pasaporte.html", import.meta.url), "utf8");
  const politica = html.match(/http-equiv="Content-Security-Policy"\s+content="([^"]+)"/)[1];
  const directivas = politica.split(";").map((d) => d.trim());
  assert.ok(directivas.includes("img-src 'self' data: blob:"));
  assert.ok(directivas.includes("worker-src 'none'"));
  assert.match(html, /id="archivo"\s+type="file"\s+accept="image\/\*"/);
  assert.doesNotMatch(html, /id="(?:escanear|lectorBarras|leerTitulo|releer|fotoCatalogo|imagenFunko|imagenSWU)"/);
});
