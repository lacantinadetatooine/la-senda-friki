import test from "node:test";
import assert from "node:assert/strict";
import { extraer } from "../pasaporte/lectura.mjs";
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
