import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { ean, tipoCodigo, buscarCodigo } from "../pasaporte/codigos.mjs";

test("Normaliza UPC, conserva ceros, valida el dígito y evita consultas de otros productos", async () => {
  assert.equal(ean("889698523523"), "0889698523523");
  assert.equal(ean("978-1-4012-4525-2"), "9781401245252");
  for (const n of [
    "",
    "000000000000",
    "9781401245251",
    "1234",
    "8e89698523523",
    "978140124525255555",
  ])
    assert.equal(ean(n), "");
  assert.equal(tipoCodigo("9790000000000"), "");
  assert.equal(await buscarCodigo("889698523523", "comic"), null);
  assert.equal(await buscarCodigo("9781401245252", "funko"), null);
});
test("Las referencias Funko se consultan en local y no se completan números ausentes", async (t) => {
  const url = new URL("../pasaporte/funko.json", import.meta.url);
  t.mock.method(globalThis, "fetch", async (u) => {
    assert.equal(u.href, url.href);
    return new Response(readFileSync(url));
  });
  for (const [numero, patron] of [
    ["889698523523", /Ahsoka/],
    ["849803044688", /Professor X/],
    ["889698132602", /Darkwing Duck/],
  ]) {
    assert.match((await buscarCodigo(numero, "funko")).titulo, patron);
  }
  assert.equal(await buscarCodigo("889698000000", "funko"), null);
});
test("Open Library recibe solo el ISBN, sin credenciales ni foto. Se respeta la edición solicitada", async (t) => {
  const fetch = t.mock.method(globalThis, "fetch", async (url, opciones) => {
    assert.equal(opciones.credentials, "omit");
    assert.equal(opciones.referrerPolicy, "no-referrer");
    assert.equal(opciones.body, undefined);
    assert.equal(
      url,
      "https://openlibrary.org/api/books?bibkeys=ISBN:9781401245252&format=json&jscmd=data",
    );
    return Response.json({ "ISBN:9781401245252": { title: "Watchmen" } });
  });
  assert.equal(
    (await buscarCodigo("9781401245252", "comic")).titulo,
    "Watchmen",
  );
  fetch.mock.mockImplementation(async () =>
    Response.json({ "ISBN:otro": { title: "Otro" } }),
  );
  assert.equal(await buscarCodigo("9781401245252", "comic"), null);
  fetch.mock.mockImplementation(async () => new Response("", { status: 429 }));
  await assert.rejects(buscarCodigo("9781401245252", "comic"));
});

import { codigoEnTexto, normalizarCodigo } from "../pasaporte/codigos.mjs";
const etiqueta = (...textos) =>
  codigoEnTexto(textos.map((text) => ({ text, confidence: 90 })));
test("Galactus 1519 por UPC, EAN o Item No. sin depender de la tienda", async () => {
  for (const id of ["889698835886", "0889698835886", "83588"]) {
    const ficha = await buscarCodigo(id, "funko");
    assert.equal(ficha.titulo, "Galactus · #1519");
    assert.match(ficha.obra, /Los 4 Fantásticos/);
  }
  assert.equal(normalizarCodigo("1519", "funko"), "");
  assert.equal(normalizarCodigo("83588", "comic"), "");
  assert.equal(await buscarCodigo("889698835887", "funko"), null);
  assert.equal(etiqueta("8 89698 83588 6", "Item No. 83588"), "0889698835886");
  assert.equal(etiqueta("EAN 0889698835886"), "0889698835886");
  assert.equal(etiqueta("Item No. 83588"), "83588");
  assert.equal(etiqueta("FAC-046670-25093", "83588", "1519"), "");
  assert.equal(etiqueta("Item No. 83588", "Item No. 52352"), "");
  assert.equal(etiqueta("Item No. 83588", "889698523523"), "");
});
