import {
  variantesDe,
  nuevasVariantes,
  rotuloVariante,
  datosVariante,
} from "../pasaporte/variantes.mjs";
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

test("El desplegable de La Tercera Hermana resuelve las tres impresiones oficiales de Icons 2027", async () => {
  const grupo = "6b070f0ae43167f267a31026";
  const standard = indice.porId.get("6b0830626685a37424504eca");
  const opciones = await variantesDe(standard, null, indice);
  assert.deepEqual(opciones.map(rotuloVariante), [
    "Standard · N.º 102",
    "Hyperspace · N.º 291",
    "Hyperspace Foil · N.º 469",
  ]);
  assert.equal(new Set(opciones.map((f) => f.foto)).size, 3);
  assert.ok(
    opciones.every(
      (f) => f.grupo === grupo && f.enlace.includes("printing=" + f.ref),
    ),
  );
  assert.deepEqual(
    await variantesDe(null, { grupoSWU: grupo }, indice),
    opciones,
  );
  assert.deepEqual(
    await variantesDe({ titulo: standard.titulo }, {}, indice),
    [],
  );
});
test("Una variante cambia el crédito de arte y solo sustituye la petición pendiente del ilustrador anterior", () => {
  const anterior = {
    autor: "Aitor Prieto",
    firma: "Aitor Prieto",
    rolFirma: "ilustrador",
  };
  const showcase = poggles.find(({ f }) => f.version === "Showcase").f;
  const datos = datosVariante(showcase, anterior);
  assert.equal(datos.variante, "especial");
  assert.notEqual(datos.autor, anterior.autor);
  assert.equal(datos.firma, showcase.firma);
  for (const cambios of [
    { firmada: true },
    { rolFirma: "actor" },
    { firma: "Otra persona" },
  ])
    assert.equal(
      "firma" in datosVariante(showcase, { ...anterior, ...cambios }),
      false,
    );
  assert.equal(
    datosVariante(poggles.find(({ f }) => f.normal).f, datos).variante,
    "normal",
  );
});

test("El crédito de la carta no elige a quién pedir la firma", () => {
  for (const { f } of poggles) {
    for (const previa of [
      {},
      { firma: "", rolFirma: "" },
      { autor: f.firma, firma: f.firma },
      { firma: "", rolFirma: "ilustrador" },
    ]) {
      const datos = datosVariante(f, previa);
      assert.equal(datos.autor, f.firma);
      assert.equal("firma" in datos, false);
      assert.equal("rolFirma" in datos, false);
    }
  }
});

test("Marcar dos variantes conserva la principal y crea dos ejemplares independientes sin autógrafos", () => {
  const [base, hyper, foil] = indice.porCarta.get("6b070f0ae43167f267a31026");
  const precios = { swu: { [foil.ref]: [1, "Foil", 4, "Rare"] } };
  const altas = nuevasVariantes(
    [base, hyper, foil, hyper],
    new Set(),
    base.ref,
    precios,
  );
  assert.deepEqual(
    altas.map((p) => p.swu),
    [hyper.ref, foil.ref],
  );
  for (const p of altas) {
    assert.equal(p.firmada, false);
    assert.equal(p.firma, "");
    assert.equal(p.rolFirma, null);
    assert.equal(p.foto, undefined);
    assert.equal(p.firmaExtra, undefined);
    assert.equal(p.id, undefined);
    assert.equal(p.evento, "");
    assert.equal(p.autor, "Toni Infante");
    assert.equal(p.variante, "especial");
  }
  assert.equal(altas[1].rareza, "Rara");
  assert.deepEqual(
    nuevasVariantes([hyper, foil], new Set([hyper.ref]), base.ref, precios),
    [altas[1]],
  );
  assert.deepEqual(
    nuevasVariantes(
      [hyper, foil],
      new Set([hyper.ref, foil.ref]),
      base.ref,
      precios,
    ),
    [],
  );
});

test("Las variantes de otros juegos se guardan por la referencia del mercado y el ilustrador de cada edición", () => {
  const base = {
    juego: "One Piece",
    titulo: "Carta",
    coleccion: "OP18",
    normal: true,
    ref: "op:1:normal",
  };
  const otra = { ...base, normal: false, ref: "op:2:foil", firma: "Artista" };
  const [p] = nuevasVariantes([base, otra], new Set(), base.ref);
  assert.equal(p.swu, null);
  assert.equal(p.mercado, otra.ref);
  assert.equal(p.autor, otra.firma);
  assert.equal(p.firma, "");
  assert.equal(p.rolFirma, null);
});
