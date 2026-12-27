import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  normalizarCodigo,
  buscarCodigo,
  buscarLocal,
  porPortada,
  codigoComicEnTexto,
  buscarLibros,
} from "../pasaporte/codigos.mjs";
import fichas from "../pasaporte/fichas-comic.mjs";
import { motivo } from "../pasaporte/coincidencias.mjs";

const linea = (text) => ({ text, confidence: 90 });
test("Cada portada corresponde a una edición con código válido y sin firma inicial", async () => {
  const portadas = JSON.parse(
    readFileSync(new URL("../pasaporte/portadas-comic.json", import.meta.url)),
  );
  assert.equal(fichas.length, new Set(fichas.map((f) => f.codigo)).size);
  for (const f of fichas) {
    assert.equal(normalizarCodigo(f.codigo, "comic"), f.codigo);
    assert.equal((await buscarCodigo(f.codigo, "comic")).titulo, f.titulo);
    assert(!f.firma && !f.firmada);
    assert(
      f.creditos.length &&
        f.creditos.every((c) => c.length === 2 && c.every(Boolean)),
    );
  }
  for (const p of portadas) {
    assert.equal((await buscarCodigo(p.isbn, "comic")).titulo, p.titulo);
    assert.equal(Buffer.from(p.patron, "base64").length % 36, 0);
  }
});
test("Distingue los tomos seis de Planeta y Marvel sin convertir los apellidos en título", async () => {
  const opciones = buscarLocal("Aphra 6");
  assert.equal(opciones.length, 3);
  assert.equal(
    opciones.find((f) => f.editorial === "Marvel").codigo,
    "9781302948030",
  );
  const candidatas = porPortada([linea("WONG JUNG")]);
  assert(candidatas.length > 1);
  assert(candidatas.every((f) => !f.titulo.includes("WONG")));
  const f = await buscarCodigo("ISBN 978-84-1161-081-0", "comic");
  assert.equal(f.editorial, "Planeta Cómic");
  assert.deepEqual(f.creditos.slice(0, 4), [
    ["Alyssa Wong", "Guion"],
    ["Minkyu Jung", "Dibujo"],
    ["Natacha Bustos", "Dibujo"],
    ["Rachelle Rosenberg", "Color"],
  ]);
  const invitada = {
    nombre: "Natacha Bustos",
    alias: [],
    obras: [],
    sagas: [],
  };
  const pieza = { tipo: "comic", comic: f, titulo: f.titulo };
  assert.match(motivo(pieza, invitada, "x"), /Dibujo/);
  assert.equal(motivo({ ...pieza, firma: "Alyssa Wong" }, invitada, "x"), "");
  assert.equal(motivo({ ...pieza, firmada: true }, invitada, "x"), "");
});
test("ISBN-10, OCR de contraportada y códigos ambiguos", () => {
  assert.equal(normalizarCodigo("0-306-40615-2", "comic"), "9780306406157");
  assert.equal(normalizarCodigo("0-306-40615-1", "comic"), "");
  assert.equal(
    codigoComicEnTexto([linea("ISBN 978-84-1161-081-0")]),
    "9788411610810",
  );
  assert.equal(
    codigoComicEnTexto([linea("9788411610810"), linea("9788411612449")]),
    "",
  );
  assert.equal(normalizarCodigo("9788411610811", "comic"), "");
});
test("Una serie con UPC sin suplemento necesita que se elija la variante", async (t) => {
  t.mock.method(globalThis, "fetch", () => assert.fail("Los UPC son locales"));
  const grupo = await buscarCodigo("759606209170", "comic");
  assert(!grupo.titulo);
  assert(grupo.opciones.length > 1);
  const a = await buscarCodigo("759606209170 04011", "comic"),
    b = await buscarCodigo("759606209170 04021", "comic");
  assert.notEqual(a.titulo, b.titulo);
  assert.equal(a.creditos[0][0], "Gail Simone");
  assert.notDeepEqual(a.creditos.at(-1), b.creditos.at(-1));
  assert.equal(
    (await buscarCodigo("759606209170 99999", "comic")).opciones.length,
    0,
  );
});
test("Open Library aporta editorial y funciones. La búsqueda manual conserva cada edición", async (t) => {
  t.mock.method(globalThis, "fetch", async (url) =>
    url.includes("api/books")
      ? Response.json({
          "ISBN:9780306406157": {
            title: "Ejemplo",
            publishers: [{ name: "Editorial A" }],
            authors: [{ name: "Autora" }],
            contributors: [{ name: "Artista", role: "Colorist" }],
          },
        })
      : url.includes("search.json")
        ? Response.json({
            docs: [
              {
                title: "Ejemplo",
                author_name: ["Otra persona"],
                editions: { docs: [{ publisher: ["Editorial B"] }] },
              },
            ],
          })
        : Response.json({
            items: [
              {
                volumeInfo: {
                  title: "Ejemplo",
                  publisher: "Editorial C",
                  authors: ["Nombre"],
                },
              },
            ],
          }),
  );
  const libro = await buscarCodigo("9780306406157", "comic");
  assert.equal(libro.editorial, "Editorial A");
  assert.deepEqual(libro.creditos, [
    ["Autora", "Autoría"],
    ["Artista", "Color"],
  ]);
  assert.deepEqual(
    (await buscarLibros("Ejemplo")).map((f) => f.editorial),
    ["Editorial C", "Editorial B"],
  );
});
test("Un resultado que solo trae el título recupera los créditos del mismo ISBN", async (t) => {
  t.mock.method(globalThis, "fetch", async (url) =>
    url.includes("api/books")
      ? Response.json({
          "ISBN:9780306406157": {
            title: "Mi título",
            publishers: [{ name: "Editorial A" }],
          },
        })
      : Response.json({
          items: [
            {
              volumeInfo: {
                title: "Título alternativo",
                industryIdentifiers: [{ identifier: "9780306406157" }],
                authors: ["Autora"],
              },
            },
          ],
        }),
  );
  const libro = await buscarCodigo("9780306406157", "comic");
  assert.equal(libro.titulo, "Mi título");
  assert.equal(libro.editorial, "Editorial A");
  assert.deepEqual(libro.creditos, [["Autora", "Autoría"]]);
});
test("Open Library necesita la clave de la obra y la de su edición para devolver los ISBN", async (t) => {
  t.mock.method(globalThis, "fetch", async (url) => {
    if (!url.includes("openlibrary"))
      return new Response(null, { status: 429 });
    const campos = new URL(url).searchParams.get("fields").split(",");
    assert(campos.includes("key") && campos.includes("editions.key"));
    return Response.json({
      docs: [
        {
          title: "Hellboy",
          author_name: ["Mike Mignola"],
          editions: {
            docs: [
              {
                key: "/books/OL12380676M",
                title: "Hellboy Volume 8",
                cover_i: 2958479,
                language: ["eng"],
                publisher: ["Dark Horse"],
                publish_date: ["June 25, 2007"],
                isbn: ["9781593078966", "159307896X"],
              },
            ],
          },
        },
      ],
    });
  });
  const [edicion] = await buscarLibros("Hellboy");
  assert.equal(edicion.codigo, "9781593078966");
  assert.equal(edicion.editorial, "Dark Horse");
  assert.equal(edicion.cubierta, "2958479");
  assert.equal(edicion.libro, "OL12380676M");
});
