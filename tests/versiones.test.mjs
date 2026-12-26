import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  familia,
  compararVersiones,
  recuento,
  nombreVersion,
} from "../pasaporte/versiones.mjs";
import { indiceSWU } from "../pasaporte/swu.mjs";
import { catalogoSWU } from "../pasaporte/cotizacion.mjs";
const indice = indiceSWU(
  JSON.parse(readFileSync(new URL("../pasaporte/swu.json", import.meta.url))),
);
const poggles = indice.porCarta
  .get("6abb9a8fec4dc2579c2844ec")
  .map((f, orden) => ({
    p: {
      tipo: "carta",
      titulo: f.titulo,
      obra: "Star Wars · " + f.coleccion,
      swu: f.ref,
      variante: f.normal ? "normal" : "especial",
    },
    f,
    orden,
  }));
test("Muestra una sola carta con Showcase antes que Hiperespacio y Normal, incluso sin precio", () => {
  const filas = poggles.map((item, i) => ({
    ...item,
    dato: i === 2 ? null : { fecha: new Date().toISOString(), eur: 50 - i },
  }));
  assert.equal(new Set(filas.map(familia)).size, 1);
  assert.deepEqual(filas.sort(compararVersiones).map(nombreVersion), [
    "Showcase",
    "Hiperespacio",
    "Normal",
  ]);
  assert.equal(filas[0].dato, null);
  assert.equal(recuento(filas).texto, "3 versiones");
  assert.equal(
    recuento([...filas, filas[1]]).texto,
    "3 versiones · 4 ejemplares",
  );
  assert.equal(recuento([filas[0], filas[0]]).texto, "2 copias");
});
test("Una foto de Poggle especial aún sin impresión exacta comparte grupo pero conserva su incertidumbre", () => {
  const p = { ...poggles[1].p, swu: null };
  const consulta = catalogoSWU(p, indice);
  assert.equal(consulta.f, undefined);
  assert.equal(familia({ p, consulta }), familia(poggles[0]));
  assert.notEqual(
    familia(poggles[0]),
    familia({ ...poggles[0], f: { grupo: "distinto" } }),
  );
});
test("One Piece usa el número de carta, Magic la identidad de Scryfall y Pokémon la carta sin el acabado", () => {
  const p = { tipo: "carta", titulo: "Saint Gunko", obra: "One Piece" };
  const op = (codigo, ref) =>
    familia({ p, f: { juego: "One Piece", codigo, ref } });
  assert.equal(
    op("OP18-065", "op:732985:foil"),
    op("OP18-065", "op:733596:foil"),
  );
  assert.notEqual(op("OP18-065"), op("OP18-084"));
  const mtg = (ref, oraculo) =>
    familia({ p: { ...p, mercado: ref }, f: { oraculo } });
  assert.equal(
    mtg("mtg:tmt:29:es:nonfoil", "abc"),
    mtg("mtg:tmt:229:en:foil", "abc"),
  );
  assert.notEqual(
    mtg("mtg:tmt:29:es:nonfoil", "abc"),
    mtg("mtg:tmt:229:en:foil", "xyz"),
  );
  const pokemon = (ref) => familia({ p: { ...p, mercado: ref } });
  assert.equal(pokemon("pkm:xy8-63:normal"), pokemon("pkm:xy8-63:holofoil"));
  assert.notEqual(pokemon("pkm:xy8-63:normal"), pokemon("pkm:xy8-64:normal"));
});
test("Las altas manuales respetan saga y expansión y omiten los nombres provisionales", () => {
  const p = { tipo: "carta", obra: "Cartas · Primera", titulo: "La luz" };
  const otra = (datos) => familia({ p: { ...p, ...datos } });
  assert.equal(otra({}), otra({ variante: "especial", titulo: "LA LUZ" }));
  assert.notEqual(otra({}), otra({ obra: "Cartas · Segunda" }));
  assert.notEqual(
    otra({ titulo: "Carta · Sin identificar" }),
    otra({ titulo: "Carta · Sin identificar" }),
  );
});
