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
