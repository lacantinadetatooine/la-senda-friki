import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  juego,
  secciones,
  duplicada,
  rareza,
  anteriores,
} from "../pasaporte/coleccion.mjs";
import { leerFicha, precioSWU, resumen } from "../pasaporte/mercado.mjs";
const carta = {
  tipo: "carta",
  titulo: "Hera",
  obra: "Star Wars · Icons",
  variante: "especial",
  autor: "Aitor Prieto",
  firma: "Otra firma",
  rareza: "UC",
  id: 3,
  swu: "abc",
};
const y = {
  ...carta,
  id: 1,
  swu: "def",
  titulo: "A",
  variante: "normal",
  rareza: "L",
  posicion: 1,
};
const piezas = [
  carta,
  { tipo: "carta", obra: "One Piece" },
  { tipo: "carta", obra: "Pokémon" },
  y,
];
test("Mantiene grupos por fecha de alta y ordena dentro de cada juego", () => {
  assert.deepEqual(
    secciones(piezas, {}).map(([k]) => k),
    ["Star Wars Unlimited", "One Piece", "Pokémon"],
  );
  for (const orden of ["az", "manual", "rareza", "antiguas"])
    assert.equal(secciones(piezas, { orden })[0][1][0], y);
  assert.equal(rareza("UC"), "Poco común");
  assert.equal(
    juego({ tipo: "carta", mercado: "mtg:tmt:29:es:foil" }),
    "Magic",
  );
  assert(anteriores.includes("San Diego Comic-Con Málaga 2026"));
});
test("Cruza autor, colección y versión independientemente de la firma deseada", () => {
  assert.deepEqual(
    secciones(piezas, {
      artista: "aitor prieto",
      coleccion: "Star Wars Unlimited",
      variante: "especial",
    })[0][1],
    [carta],
  );
  assert.deepEqual(secciones(piezas, { artista: "otro" }), []);
});
test("Distingue una copia de otra impresión o de la propia pieza al editar", () => {
  assert(!duplicada(carta, piezas));
  assert(duplicada({ ...carta, id: null }, piezas));
  assert(!duplicada({ ...carta, id: null, swu: "otra" }, piezas));
  assert(duplicada({ ...carta, id: null, swu: null }, piezas));
});
test("Solo extrae identificadores de enlaces compatibles", () => {
  for (const s of [
    "http://scryfall.com/card/tmt/29",
    "https://scryfall.com.ejemplo.org/card/tmt/29",
    "https://a:b@scryfall.com/card/tmt/29",
    "javascript:alert(1)",
    "https://www.tcgplayer.com/product/1x/",
  ])
    assert.equal(leerFicha(s), null);
  assert.deepEqual(leerFicha("https://scryfall.com/card/tmt/29/es/april"), {
    juego: "mtg",
    id: "tmt/29/es",
  });
  assert.deepEqual(
    leerFicha(
      "https://en.onepiece-cardgame.com/images/cardlist/card/ST13-002_p1.png?261124",
    ),
    { juego: "op", id: "ST13-002" },
  );
  assert.deepEqual(
    leerFicha(
      "https://www.pokemon.com/us/pokemon-tcg/pokemon-cards/series/xy8/63/",
    ),
    { juego: "pkm", id: "xy8-63" },
  );
});
test("La guía diferencia Poggle Hiperespacio y Showcase y no presenta precios antiguos como actuales", () => {
  const guia = JSON.parse(
    readFileSync(new URL("../pasaporte/precios.json", import.meta.url)),
  );
  const swu = JSON.parse(
    readFileSync(new URL("../pasaporte/swu.json", import.meta.url)),
  );
  const enlaces = ["012", "284", "794"].map(
    (n) =>
      precioSWU(
        { ref: swu.cartas.find((c) => c[2] === "HMW" && c[3] === n)[1] },
        guia,
      ).enlace,
  );
  assert.equal(new Set(enlaces).size, 3);
  assert.match(enlaces[1], /product\/720245\?/);
  assert.match(enlaces[2], /Printing=Foil/);
  assert.equal(
    resumen({ usd: 42, fecha: "2020-04-04" }).valor,
    "Consultar precio",
  );
  assert.equal(
    resumen({ usd: null, fecha: new Date().toISOString() }).valor,
    "Sin precio",
  );
});
