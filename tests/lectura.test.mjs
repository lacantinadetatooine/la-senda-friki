import test from "node:test";
import assert from "node:assert/strict";
import { extraer, sinMargenes } from "../pasaporte/lectura.mjs";
import { motivo } from "../pasaporte/coincidencias.mjs";

const leer = (...datos) =>
  extraer(
    datos.map((text, i) => ({
      text,
      confidence: 95,
      alto: 40,
      y: i / datos.length,
    })),
  );
test("Lee carta, saga y artista sin depender de la foto en el servidor", () => {
  const p = leer(
    "STAR WARS",
    "LUKE SKYWALKER",
    "Trading Card",
    "Illus. Ada Sol",
    "040/120",
  );
  assert.deepEqual(p, {
    tipo: "carta",
    titulo: "LUKE SKYWALKER",
    obra: "Star Wars",
    firma: "Ada Sol",
  });
  assert.equal(motivo(p, { nombre: "Ada Sol" }, "feria"), "Artista elegido");
});
test("Descarta ruido, títulos de reglas y textos sin confianza", () => {
  assert.equal(extraer([{ text: "Star Wars", confidence: 30 }]).titulo, "");
  assert.equal(leer("© Ejemplo", "ISBN 123456789").titulo, "");
  assert.equal(leer("BÁSICO Pikachu PS 60", "Debilidad").titulo, "Pikachu");
});
test("Detecta el nombre en la caja y evita seleccionar dos créditos", () => {
  const f = leer("Funko POP!", "STAR WARS", "DARTH VADER", "Vinyl Figure");
  assert.equal(f.tipo, "funko");
  assert.equal(f.titulo, "DARTH VADER");
  assert.equal(leer("Guion: Alba Sol", "Dibujo: Marc Abril").firma, "");
  assert.equal(leer("llustración: Alma Fuentes").firma, "Alma Fuentes");
});
test("Cruza una obra del catálogo privado aunque no esté en la lista habitual", () => {
  const p = extraer(
    [{ text: "Cielo azul", confidence: 90, alto: 100, y: 0.1 }],
    [{ sagas: ["Cielo azul"], obras: [] }],
  );
  assert.equal(p.obra, "Cielo azul");
  assert.equal(
    motivo(p, { sagas: ["Cielo azul"], obras: [] }, "con"),
    "Obra o saga · Cielo azul",
  );
});
test("Corrige la inicial ausente y obtiene la saga, sin adivinar una variante", () => {
  const p = leer("ON MOTHMA");
  assert.equal(p.titulo, "Mon Mothma");
  assert.equal(p.obra, "Star Wars");
  assert.equal(p.firma, "");
  assert.equal(leer("Mon Mothma").obra, "Star Wars");
  assert.equal(leer("EIA ORGANA").titulo, "Leia Organa");
  assert.equal(leer("Mothma").obra, "");
  assert.equal(leer("ON MOTHMA", "Saga: Otro universo").obra, "Otro universo");
});

import { calcular, formatos, evaluar } from "../pasaporte/encuadre.mjs";
const linea = (text, y, alto = 36) => ({ text, y, alto, confidence: 95 });
test("Las reglas, ataques, siglas sueltas y marcas no nombran una pieza", () => {
  for (const t of [
    "0. Vanishing Strike",
    "Vanishing Strike",
    "los hechizos que lanzaste este turno.",
    "UN",
    "AN",
    "ERG",
    "Pokémon",
  ])
    assert.equal(leer(t).titulo, "");
  const p = extraer(
    [
      linea("BÁSICO Mewtwo PS 230", 0.03),
      linea("Vanishing Strike", 0.62, 85),
      linea("Illus. Ada Sol", 0.94),
    ],
    [],
    "carta",
  );
  assert.equal(p.titulo, "Mewtwo");
  assert.equal(p.firma, "Ada Sol");
  assert.equal(
    extraer([linea("Texto grande de reglas", 0.63)], [], "carta").titulo,
    "",
  );
  assert.equal(
    extraer(
      [linea("SUPERGIRL", 0.1), linea("Texto al pie", 0.9, 100)],
      [],
      "comic",
    ).titulo,
    "SUPERGIRL",
  );
  assert.equal(
    extraer(
      [linea("Logo gigante", 0.1, 100), linea("Leia Organa", 0.75)],
      [],
      "funko",
    ).titulo,
    "Leia Organa",
  );
});
test("Encuadre y recorte coinciden con zoom y desplazamiento en ambos sentidos", () => {
  for (const ratio of [...Object.values(formatos).map((f) => f.ratio), 1.32])
    for (const fija of [true, false])
      for (const z of [1, 2.4, 4])
        for (const offset of [-5000, 0, 5000]) {
          const {
            marco: [x, y, w, h],
            destino: [u, v, d, e],
            origen: [a, b, c, f],
          } = calcular(1280, 720, 360, 485, ratio, z, offset, -offset, fija);
          assert(
            a >= -1e-6 &&
              b >= -1e-6 &&
              a + c <= 1280.00001 &&
              b + f <= 720.00001,
          );
          assert(Math.abs(c / f - ratio) < 1e-6);
          assert(
            Math.abs(u + (d * a) / 1280 - x) < 1e-6 &&
              Math.abs(v + (e * b) / 720 - y) < 1e-6,
          );
          assert(
            Math.abs((c * d) / 1280 - w) < 1e-6 &&
              Math.abs((f * e) / 720 - h) < 1e-6,
          );
        }
});
test("No dispara en la oscuridad, sin detalle ni al mover el encuadre", () => {
  const pix = new Uint8ClampedArray(112 * 112 * 4);
  assert.match(evaluar(pix, 112).aviso, /luz/);
  pix.fill(145);
  const inicial = evaluar(pix, 112);
  assert.match(inicial.aviso, /enfoca/);
  for (let y = 10; y < 102; y++)
    for (let x = 10; x < 102; x++)
      pix.fill(20, 4 * (112 * y + x), 4 * (112 * y + x + 1));
  const mov = evaluar(pix, 112, inicial.gris);
  assert.match(mov.aviso, /quieto/);
  assert.equal(evaluar(pix, 112, mov.gris).aviso, "");
});

test("Lee títulos en la mitad inferior y combina dos líneas del mismo cuerpo", () => {
  const p = extraer(
    [
      linea("ALAN MOORE", 0.53, 21),
      linea("BRIAN BOLLAND", 0.58, 20),
      linea("B A T M A N", 0.63, 13),
      linea("LA BROMA", 0.69, 57),
      linea("A S E S I N A", 0.78, 54),
    ],
    [],
    "comic",
  );
  assert.deepEqual(p, {
    tipo: "comic",
    titulo: "Batman · La broma asesina",
    obra: "Batman",
    firma: "",
  });
  assert.equal(
    extraer(
      [
        linea("Nombre Apellido", 0.21, 16),
        linea("El planeta", 0.67, 52),
        linea("perdido", 0.74, 55),
      ],
      [],
      "comic",
    ).titulo,
    "El planeta perdido",
  );
  assert.deepEqual(formatos.comic.zonas, [[0, 1]]);
});
test("Aprovecha un subtítulo inequívoco y evita asignar artistas de otra ilustración", () => {
  const pista = linea("CLINGING TO HOPE", 0.12);
  const esperado = {
    tipo: "carta",
    titulo: "Mon Mothma",
    obra: "Star Wars",
    firma: "Afif Khaled",
  };
  assert.deepEqual(extraer([pista], [], "carta"), esperado);
  assert.deepEqual(
    extraer(
      [{ ...linea("MON MOTHMA", 0.06), confidence: 25 }, pista],
      [],
      "carta",
    ),
    esperado,
  );
  assert.equal(
    extraer([linea("FORMING A COALITION", 0.12)], [], "carta").firma,
    "",
  );
  assert.equal(
    extraer([linea("LUKE SKYWALKER", 0.04), pista], [], "carta").firma,
    "",
  );
  assert.notEqual(extraer([pista], [], "comic").obra, "Star Wars");
  assert.notEqual(
    extraer([linea("CLINGING TO HOPE", 0.68)], [], "carta").titulo,
    "Mon Mothma",
  );
});

test("El frontal del Funko requiere nombre o serie además del número", () => {
  const leerCaja = (...t) =>
    extraer(
      t.map((text, i) => linea(text, i ? 0.82 : 0.05)),
      [],
      "funko",
    );
  assert.equal(
    leerCaja("1519", "GALACTUS", "BOBBLEHEAD").titulo,
    "Galactus · #1519",
  );
  assert.equal(
    leerCaja("The Fantastic 4 1519", "FIGURINE EN VINYLE").obra,
    "Los 4 Fantásticos · Marvel",
  );
  assert.equal(leerCaja("1519", "Otra figura").titulo, "Otra figura");
  assert.equal(leerCaja("Marvel", "GALACTUS").titulo, "GALACTUS");
});

import { readFileSync } from "node:fs";
import { reconocerCarta } from "../pasaporte/catalogo.mjs";
const catalogo = JSON.parse(
  readFileSync(new URL("../pasaporte/cartas.json", import.meta.url)),
);
const buscarCarta = (...ls) => reconocerCarta(ls, catalogo);

test("Black One se recupera por subtítulo, por código o por ambas pistas", () => {
  for (const pistas of [
    [linea("DRAW FIRE, TWICE", 0.12)],
    [linea("IC27 • EN R 116/194", 0.94)],
    [
      linea("UNIT", 0.04),
      linea("DRAW FIRE, TWICE", 0.12),
      linea("RENATO ROLDAN", 0.94),
    ],
  ]) {
    const ficha = buscarCarta(...pistas);
    assert.deepEqual(ficha, {
      tipo: "carta",
      titulo: "Black One",
      obra: "Star Wars",
      firma: "Renato Roldan",
      catalogo: true,
    });
  }
  assert.equal(buscarCarta(linea("DRAW FIRE, TWICE", 0.64)), null);
});
test("Una palabra de un nombre no es un subtítulo y la versión no se adivina", () => {
  const f = buscarCarta(
    linea("STAR WARS", 0.02),
    linea("LUKE SK YWALKER", 0.08),
    linea("Vanishing Strike", 0.73),
  );
  assert.equal(f.titulo, "Luke Skywalker");
  assert.equal(f.firma, "");
  assert.equal(f.variante, undefined);
  assert.equal(
    buscarCarta(linea("UNIT", 0.02), linea("FORMING A COALITION", 0.1)).firma,
    "",
  );
  assert.equal(buscarCarta(linea("SEC-EN 367", 0.95)).firma, "Afif Khaled");
});
test("Pokémon compara ataque, PS y número sin atribuir ataques genéricos", () => {
  for (const pistas of [
    [linea("HP 230", 0.07), linea("Vanishing Strike", 0.73)],
    [linea("230 PS", 0.05), linea("Pokémon", 0.78), linea("63/162", 0.94)],
  ]) {
    const f = buscarCarta(...pistas);
    assert.equal(f.titulo, "M Mewtwo-EX");
    assert.equal(f.firma, "5ban Graphics");
  }
  assert.equal(buscarCarta(linea("Vanishing Strike", 0.66)), null);
  assert.equal(buscarCarta(linea("63/162", 0.94)), null);
  assert.equal(
    buscarCarta(linea("Pokémon", 0.78), linea("63/162", 0.94)),
    null,
  );
  assert.equal(
    buscarCarta(linea("90 PS", 0.05), linea("63/162", 0.94)).titulo,
    "Mr. Mime",
  );
  assert.equal(
    buscarCarta(linea("Pokémon", 0.62), linea("Tackle", 0.68)),
    null,
  );
});
test("One Piece lee el código o la banda inferior con contexto", () => {
  assert.equal(buscarCarta(linea("OP01-001", 0.95)).titulo, "Roronoa Zoro");
  assert.equal(
    buscarCarta(linea("Whitebeard Pirates", 0.7), linea("Portgas.D.Ace", 0.87))
      .titulo,
    "Portgas D. Ace",
  );
  assert.equal(buscarCarta(linea("Shanks", 0.87)), null);
});
test("Pokémon V requiere datos del encabezado y del pie", () => {
  const carta = buscarCarta(
    linea("Basic", 0.03),
    linea("ictini Y", 0.04),
    linea("y Victini LA", 0.04),
    linea("Y rule", 0.91),
  );
  assert.equal(carta.titulo, "Victini V");
  assert.equal(carta.firma, "");
});

import {
  reconocerEdicion,
  porIlustracion,
  sugerencias,
} from "../pasaporte/artistas.mjs";
const datos = JSON.parse(
  readFileSync(new URL("../pasaporte/artistas.json", import.meta.url)),
);
const edicion = (...ls) => reconocerEdicion(ls, datos);
test("Unlimited en español distingue títulos, ilustraciones y créditos", () => {
  const jefe = edicion(linea("JEFE VERDE", 0.08));
  assert.equal(jefe.obra, "Star Wars");
  assert.equal(jefe.firma, "Renato Roldan");
  const nombre = linea("LA TERCERA HERMANA", 0.08);
  assert.equal(edicion(nombre).firma, "");
  assert.equal(
    edicion(nombre, linea("LOF • ES R 010/264", 0.95)).firma,
    "Johnny Morrow",
  );
  assert.equal(
    edicion(nombre, linea("RENAUD SCHEIDT", 0.96)).firma,
    "Renaud Scheidt",
  );
  assert.equal(porIlustracion("LOF-010-b", datos).firma, "Johnny Morrow");
  assert.equal(porIlustracion("LOF-1014-b", datos).firma, "Renaud Scheidt");
  assert.equal(edicion(linea("Jefe Verde", 0.59)), null);
});
test("One Piece lee el código y la banda de nombre sin asignar créditos entre versiones", () => {
  const codigo = linea("0P01-OO7", 0.945);
  assert.equal(edicion(codigo).firma, "kankurou");
  assert.equal(
    edicion(linea("CHARACTER", 0.8), linea("CARIBOU", 0.88)).firma,
    "",
  );
  assert.equal(edicion(linea("OP01-120", 0.96)).firma, "");
  assert.equal(edicion(linea("OP01-003", 0.96)).titulo, "Monkey D. Luffy");
  assert.equal(porIlustracion("OP01-003", datos).firma, "");
  assert.equal(porIlustracion("OP01-120", datos).firma, "Makitoshi");
  assert.equal(porIlustracion("OP01-025_p1", datos).firma, "AKIRA EGAWA");
  assert.equal(edicion(linea("OP01-007", 0.2)), null);
  assert.equal(
    edicion(linea("OP01-007", 0.95), linea("Roronoa Zoro", 0.89)),
    null,
  );
  assert.ok(
    sugerencias("OP01025", datos).some((x) => x.firma === "AKIRA EGAWA"),
  );
  assert.equal(sugerencias("jefe verde", datos)[0].firma, "Renato Roldan");
});
test("Un fragmento del título necesita evidencias en el pie", () => {
  const cabecera = [linea("EVENTO", 0.035), linea("DESCARGA MAS", 0.075)];
  assert.equal(edicion(...cabecera), null);
  assert.equal(
    edicion(...cabecera, linea("FRANCOS CANNELS", 0.95)).titulo,
    "Descarga masiva",
  );
  assert.equal(edicion(linea("SEC EN R 105", 0.95)), null);
});
test("Cada huella ocupa los bytes esperados y tiene ficha en el catálogo", () => {
  const ids = JSON.parse(
    readFileSync(new URL("../pasaporte/huellas.json", import.meta.url)),
  );
  const bin = readFileSync(
    new URL("../pasaporte/huellas.bin", import.meta.url),
  );
  assert.equal(new Set(ids.map(([id]) => id)).size, ids.length);
  assert.equal(
    bin.length,
    ids.reduce((n, [id, k]) => {
      assert.ok(
        (porIlustracionMagic(id, magic) || porIlustracion(id, datos))?.titulo,
        id,
      );
      assert.ok(k >= 10 && k <= 72);
      return n + k * 36;
    }, 0),
  );
});

const lateral = (text) => ({
  ...linea(text, 0.12),
  lateral: true,
  soloCatalogo: true,
});
test("Líderes de One Piece distinguen la referencia, la firma y la marca lateral", () => {
  for (const [codigo, titulo] of [
    ["ST13-002", "Portgas D. Ace"],
    ["ST13-001", "Sabo"],
    ["ST13-003", "Monkey D. Luffy"],
  ]) {
    const codigoOCR = linea(codigo, 0.946);
    const nombre = linea(titulo.replace(" D. ", ".D."), 0.875);
    const f = edicion(codigoOCR, nombre, lateral("ejemplo.tcg"));
    assert.equal(f.titulo, titulo);
    assert.equal(f.marcaLateral, "ejemplo.tcg");
    assert.equal(f.obra, "One Piece");
    assert.equal(f.firma, "");
    assert.equal(edicion(codigoOCR).firma, "");
    assert.equal(edicion(codigoOCR, lateral("Hokuyuu")).firma, "Hokuyuu");
    assert.equal(edicion(codigoOCR, lateral("DAI-XT.")).firma, "DAI-XT.");
    assert.equal(edicion(codigoOCR, lateral("Makitoshi")).firma, "");
  }
  assert.equal(edicion(lateral("ejemplo.tcg")), null);
  assert.equal(edicion(linea("OP03-001", 0.94)).firma, "");
  assert.equal(
    edicion(linea("OP03-001", 0.94), lateral("Makitoshi")).firma,
    "Makitoshi",
  );
  assert.equal(porIlustracion("OP03-001_p2", datos).firma, "Makitoshi");
  assert.equal(porIlustracion("OP03-001_p1", datos).firma, "Anderson");
});
test("El texto de habilidades ayuda a identificar al líder sin atribuir una firma", () => {
  const reglas = linea(
    "Life cards are placed at the bottom of your deck instead of being added to your hand",
    0.65,
  );
  assert.equal(edicion(reglas).titulo, "Monkey D. Luffy");
  assert.equal(edicion(reglas).firma, "");
  assert.equal(edicion(linea("Life cards are placed at", 0.55)), null);
  assert.equal(edicion(reglas, linea("ST13-001", 0.94)), null);
});

import {
  indiceMagic,
  reconocerMagic,
  buscarMagic,
  porIlustracionMagic,
} from "../pasaporte/magic.mjs";
import { porTitulo, conEdicion } from "../pasaporte/ediciones.mjs";
const magic = indiceMagic(
  JSON.parse(readFileSync(new URL("../pasaporte/magic.json", import.meta.url))),
);
const tmt = "Teenage Mutant Ninja Turtles";
test("Magic distingue versiones por número y reconoce la puntuación del OCR", () => {
  for (const [titulo, numero, autor] of [
    ["Leonardo, líder de azul", "0016", "Nicholas Gregory"],
    ["Leonardo, líder de azul", "0196", "Daniel Elson"],
    ["April O'Neil, hacktivista", "0029", "Xabi Gaztelua"],
    ["April O'Neil, hacktivista", "0227", "Felipe Sobreiro"],
  ]) {
    const nombre = linea(titulo.replace("O'Neil", "0 Neil") + " -", 0.08);
    const impresa = reconocerMagic(
      [nombre, linea("R " + numero, 0.93), linea("TMT · SP", 0.96)],
      magic,
    );
    assert.equal(impresa.titulo, titulo);
    assert.equal(impresa.coleccion, tmt);
    assert.equal(impresa.firma, autor);
    assert.equal(buscarMagic("TMT " + numero, magic)[0].firma, autor);
    assert.equal(
      porIlustracionMagic("MTG-TMT-" + Number(numero), magic).firma,
      autor,
    );
    const parcial = reconocerMagic([nombre], magic, true);
    assert.equal(parcial.coleccion, tmt);
    assert.equal(parcial.firma, "");
    assert.equal(parcial.opciones.length, 2);
    assert.equal(
      reconocerMagic([nombre, linea("TMT SP " + autor, 0.96)], magic).firma,
      autor,
    );
    assert.equal(
      reconocerMagic(
        [nombre, linea("TMT SP", 0.96), linea("R 0080", 0.94)],
        magic,
      ),
      null,
    );
  }
});
test("Magic distingue rareza y colección al corregir una lectura incompleta", () => {
  const visual = porIlustracionMagic("MTG-TLE-80", magic);
  assert.equal(visual.titulo, "Koala-Sheep");
  assert.equal(visual.firma, "Dee Nguyen");
  assert.equal(visual.coleccion, "Avatar: The Last Airbender Eternal");
  for (const q of ["TLE 0080", "TLE C0080", "C 0080 TLE"]) {
    const opciones = buscarMagic(q, magic);
    assert.equal(opciones.length, 1);
    assert.equal(opciones[0].codigo, "TLE 80");
  }
  const opciones = buscarMagic("c0080", magic, "K eep 2%)");
  assert(opciones.length > 1);
  assert.equal(opciones[0].titulo, visual.titulo);
  assert.equal(opciones[0].firma, visual.firma);
  assert.equal(
    reconocerMagic([linea(visual.titulo, 0.07)], magic).codigo,
    visual.codigo,
  );
  const pie = [linea("C0080", 0.94), linea("TLE EN", 0.96)];
  assert.equal(
    reconocerMagic([...pie, linea("K eep 2%)", 0.07)], magic).firma,
    visual.firma,
  );
  assert.equal(
    reconocerMagic([...pie, linea("Dee Nguyen", 0.96)], magic).titulo,
    visual.titulo,
  );
  assert.equal(reconocerMagic([...pie, linea("eep", 0.07)], magic), null);
  assert.equal(reconocerMagic([linea("K eep 2%)", 0.07)], magic), null);
});
test("Magic exige corroborar el código si no hay título", () => {
  const pie = [linea("R 0029", 0.93), linea("TMT SP", 0.95)];
  assert.equal(reconocerMagic(pie, magic), null);
  assert.equal(
    reconocerMagic([...pie, linea("Xabi Gaztelua", 0.96)], magic).titulo,
    "April O'Neil, hacktivista",
  );
});
test("Disculpa aceptada distingue arte y permite completar por título sin adjudicar al primer autor", () => {
  const f = conEdicion(
    porTitulo([linea("DISCULPA ACEPTADA -", 0.08)], datos),
    datos,
  );
  assert.equal(f.titulo, "Disculpa aceptada");
  assert.equal(f.firma, "");
  assert.equal(f.coleccion, "");
  assert.equal(f.opciones.length, 2);
  for (const [ref, coleccion, artista] of [
    ["IC27-069", "Icons 2027", "Brian Matyas"],
    ["JTL-091", "Jump to Lightspeed", "Ario Murti"],
  ]) {
    const vista = conEdicion(porIlustracion(ref, datos), datos, [
      linea("JTL", 0.96),
    ]);
    assert.equal(vista.firma, artista);
    assert.equal(vista.coleccion, coleccion);
  }
});
test("Si se reutiliza el dibujo, solo el pie distingue la colección", () => {
  const titulo = linea("INSTRUCCION EN LA ACADEMIA", 0.08);
  const f = conEdicion(porTitulo([titulo], datos), datos);
  assert.equal(f.firma, "David Buisán");
  assert.equal(f.coleccion, "");
  assert.deepEqual(f.opciones.map((o) => o.codigo).sort(), ["IC27", "SOR"]);
  assert.equal(
    conEdicion(edicion(titulo), datos, [linea("SOR · ES 120", 0.96)]).coleccion,
    "Spark of Rebellion",
  );
  assert.equal(
    conEdicion(porIlustracion("SOR-120", datos), datos).coleccion,
    "",
  );
});
test("One Piece recupera la colección y el crédito de la impresión", () => {
  const f = conEdicion(porIlustracion("OP18-065", datos), datos);
  assert.equal(f.firma, "Sunohara");
  assert.equal(f.coleccion, "The Dominance of God");
});
test("El código del pie distingue IC27 aunque se lea la I como un uno", () => {
  const pie = linea("1C27-ES 69/194", 0.95);
  const f = conEdicion(
    porTitulo([linea("Disculpa aceptada", 0.08)], datos),
    datos,
    [pie],
  );
  assert.equal(f.coleccion, "Icons 2027");
  assert.equal(f.firma, "Brian Matyas");
  assert.deepEqual(f.opciones, []);
});

import {
  indiceSWU,
  leerEnlace,
  resolverEnlace,
  versionesSWU,
} from "../pasaporte/swu.mjs";
const swu = indiceSWU(
  JSON.parse(readFileSync(new URL("../pasaporte/swu.json", import.meta.url))),
);
const urlPoggle =
  "https://www.starwarsunlimited.com/es/card/6abb9a8fec4dc2579c2844ec?printing=6abbd4af28cdb4fbe99b6f4b&locale=es&fromQuery=?artists[0]=6b06e1bb76e7de9f9d5b9fcb%26printingType=all%26cardTypes[0]=leader";
test("El enlace oficial conserva la impresión, descarta los filtros y usa la cara de unidad", () => {
  const [f] = resolverEnlace(urlPoggle, swu);
  assert.equal(f.codigo, "HMW 284");
  assert.equal(f.titulo, "Poggle el Menor");
  assert.equal(f.firma, "Aitor Prieto");
  assert.equal(f.coleccion, "Mundos de origen");
  assert.equal(f.version, "Hiperespacio");
  assert.ok(
    f.foto.startsWith(
      "https://cdn.svc.asmodee.net/production-payload-swu/card_medias/0284b_",
    ),
  );
  assert.equal(f.enlace, urlPoggle.split("&fromQuery")[0]);
  assert.deepEqual(resolverEnlace(f.enlace, swu), [f]);
  assert.equal(resolverEnlace(urlPoggle.split("?")[0], swu).length, 3);
  assert.equal(versionesSWU(f, swu).length, 3);
});
test("No mezcla cartas ni abre dominios o impresiones no verificadas", () => {
  for (const s of [
    "",
    urlPoggle.replace("https:", "http:"),
    urlPoggle.replace(".com/", ".com.ejemplo.org/"),
    urlPoggle + "&printing=1",
    urlPoggle.replace("/card/", "/set/"),
  ]) {
    assert.equal(leerEnlace(s), null);
  }
  assert.deepEqual(
    resolverEnlace(urlPoggle.replace("6abb9a8f", "6abb9a9f"), swu),
    [],
  );
  assert.deepEqual(
    resolverEnlace(urlPoggle.replace("6abbd4af", "6abbd4aa"), swu),
    [],
  );
});
test("Poggle usa el subtítulo para distinguir la carta, pero requiere el arte o el crédito para identificar la versión", () => {
  const pista = linea("QUE EMPIECEN LAS EJECUCIONES", 0.119);
  const f = conEdicion(edicion(pista), datos);
  assert.equal(f.titulo, "Poggle el Menor");
  assert.equal(f.firma, "");
  assert.equal(f.coleccion, "Mundos de origen");
  const versiones = versionesSWU(f, swu);
  assert.deepEqual(
    versiones.map((v) => v.codigo),
    ["HMW 012", "HMW 284", "HMW 794"],
  );
  assert.deepEqual(
    versiones.map((v) => v.firma),
    ["Aitor Prieto", "Aitor Prieto", "Marc Escachx"],
  );
  assert.equal(
    edicion(pista, linea("AITOR PRIETO", 0.95)).firma,
    "Aitor Prieto",
  );
  assert.equal(edicion(linea("POGGLE EL MENOR", 0.07)).firma, "");
  assert.equal(
    edicion(
      linea("POGGLE EL MENOR", 0.07),
      linea("Archiduque de la colmena Stalgasin", 0.12),
    ).firma,
    "Amad Mir",
  );
  for (const v of versiones) {
    const f = conEdicion(
      porIlustracion(v.codigo.replace(" ", "-") + "-b", datos),
      datos,
    );
    assert.equal(f.firma, v.firma);
    assert.equal(f.titulo, v.titulo);
    assert.equal(f.coleccion, v.coleccion);
  }
});
test("Las imágenes externas proceden solo del CDN oficial y las referencias son únicas", () => {
  const filas = JSON.parse(
    readFileSync(new URL("../pasaporte/swu.json", import.meta.url)),
  ).cartas;
  assert.equal(swu.porId.size, filas.length);
  for (const f of swu.porId.values()) {
    if (f.foto)
      assert.equal(new URL(f.foto).origin, "https://cdn.svc.asmodee.net");
    assert.equal(resolverEnlace(f.enlace, swu)[0], f);
  }
});

test("Al quitar bordes se recorta en píxeles de la foto, no de la miniatura CSS", () => {
  const img = {
    naturalWidth: 720,
    naturalHeight: 1000,
    width: 109,
    height: 153,
  };
  const ctx = {
    drawImage() {},
    getImageData() {
      const data = new Uint8ClampedArray(180 * 250 * 4).fill(255);
      for (let y = 20; y < 230; ++y)
        data.fill(0, (180 * y + 15) * 4, (180 * y + 165) * 4);
      return { data };
    },
  };
  globalThis.document = { createElement: () => ({ getContext: () => ctx }) };
  try {
    for (const fuente of [img, { width: 720, height: 1000 }]) {
      const salida = sinMargenes(fuente);
      assert.equal(salida.width, 600);
      assert.equal(salida.height, 840);
    }
  } finally {
    delete globalThis.document;
  }
});

test("El índice visual distingue las cartas de One Piece con el mismo título en una expansión", () => {
  const huellas = new Map(
    JSON.parse(
      readFileSync(new URL("../pasaporte/huellas.json", import.meta.url)),
    ),
  );
  const grupos = new Map();
  for (const [codigo, [nombre]] of Object.entries(datos.op)) {
    if (codigo.includes("_")) continue;
    const k = codigo.split("-")[0] + " " + nombre;
    if (!grupos.has(k)) grupos.set(k, []);
    grupos.get(k).push(codigo);
  }
  for (const ids of grupos.values()) {
    if (ids.length > 1) for (const id of ids) assert(huellas.has(id), id);
  }
});

import { catalogoSWU } from "../pasaporte/cotizacion.mjs";
test("Recupera la imagen de Centinela jedi con colección en inglés y respeta dudas de versión", () => {
  const p = {
    tipo: "carta",
    titulo: "Centinela jedi",
    obra: "Star Wars · Legends of the Force",
    autor: "Benjamin Paulus",
  };
  const { f } = catalogoSWU(p, swu, datos.sets);
  assert.equal(f.ref, "6abbba293f2b7ff70bcaea6a");
  assert.match(f.foto, /0196_/);
  assert.equal(
    catalogoSWU({ ...p, obra: "Star Wars · " + f.coleccion }, swu, datos.sets).f
      .ref,
    f.ref,
  );
  assert(!catalogoSWU({ ...p, autor: "Otro artista" }, swu, datos.sets).f);
  assert(
    !catalogoSWU({ ...p, variante: "especial" }, swu, datos.sets).f?.normal,
  );
});
test("La lámina OP18-049 de Misa Matoki y la alternativa de Sunohara tienen referencia visual distinta", () => {
  const huellas = new Map(
    JSON.parse(
      readFileSync(new URL("../pasaporte/huellas.json", import.meta.url)),
    ),
  );
  for (const [codigo, firma] of [
    ["OP18-049", "Misa Matoki"],
    ["OP18-049_p1", "Sunohara"],
  ]) {
    assert(huellas.has(codigo));
    const f = conEdicion({ ...porIlustracion(codigo, datos), codigo }, datos);
    assert.equal(f.titulo, "Mr.2.Bon.Kurei(Bentham)");
    assert.equal(f.coleccion, "The Dominance of God");
    assert.equal(f.firma, firma);
    assert.equal(f.codigo, codigo);
  }
});
