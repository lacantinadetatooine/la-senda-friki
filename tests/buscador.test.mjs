import test from "node:test";
import assert from "node:assert/strict";
import {
  indiceCarta,
  coincideCarta,
  ordenarPortadas,
} from "../pasaporte/buscador.mjs";
import { normal } from "../pasaporte/coincidencias.mjs";

const fecha = new Date().toISOString();
const ficha = (titulo, autor, eur) => ({
  p: { tipo: "carta", titulo, autor, obra: "Star Wars · Icons 2027 Edition" },
  f: { normal: true, codigo: "IC27 102" },
  dato: { fecha, eur },
});
test("Busca por palabras, tildes y códigos con o sin separadores en cualquier impresión", () => {
  const filas = [
    ficha("April O'Neil", "David Buisán", 4),
    ficha("April O'Neil", "Aitor", 2),
  ];
  filas[0].f.codigo = "IC27 469";
  const buscar = (texto) =>
    filas.some((item) =>
      coincideCarta(indiceCarta(item), normal(texto).split(" ")),
    );
  for (const q of [
    "Buisan",
    "oneil",
    "IC27-102",
    "ic27469",
    "AITOR april",
    "icons 2027",
  ])
    assert(buscar(q));
  assert(!buscar("otra carta"));
  assert.equal(indiceCarta({ p: { tipo: "funko", titulo: "April" } }), "");
});
test("Ordena por el precio de la portada, convierte dólares y deja al final precios ausentes o caducados", () => {
  const cara = ficha("A", "Toni", 12),
    otra = ficha("B", "Aitor", 9),
    barata = ficha("C", "David", 1);
  const vieja = ficha("D", "", 70);
  vieja.dato.fecha = "2020-01-01";
  const usd = ficha("E", "", null);
  usd.dato = { fecha, usd: 16, cambio: [fecha, 2] };
  const distinta = ficha("F", "", 80);
  distinta.f.normal = false;
  const grupos = [[vieja], [otra], [cara, barata], [distinta], [usd]];
  assert.deepEqual(ordenarPortadas(grupos, "precio-desc"), [
    cara,
    otra,
    usd,
    vieja,
    distinta,
  ]);
  assert.deepEqual(ordenarPortadas(grupos, "precio-asc"), [
    usd,
    otra,
    cara,
    vieja,
    distinta,
  ]);
  assert.deepEqual(ordenarPortadas(grupos, "autor"), [
    otra,
    cara,
    vieja,
    usd,
    distinta,
  ]);
  assert.deepEqual(ordenarPortadas(grupos, "autor-za"), [
    cara,
    otra,
    vieja,
    usd,
    distinta,
  ]);
});
