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
test("El catálogo español distingue tomos y grapas por número y suplemento", async (t) => {
  t.mock.method(globalThis, "fetch", () =>
    assert.fail("La consulta debe ser local"),
  );
  const civil = buscarLocal("Civil War");
  assert(
    civil.length > 10 && civil.every((f) => f.editorial === "Panini Comics"),
  );
  const tomo = await buscarCodigo("9788411014274", "comic");
  assert.match(tomo.titulo, /Civil War/);
  assert(tomo.creditos.some(([n, r]) => n === "Mark Millar" && r === "Guion"));
  const grapas = buscarLocal("Absolute Superman");
  assert(grapas.length >= 22);
  const uno = buscarLocal("Absolute Superman 1")[0];
  assert.equal(uno.codigo, "977308128700400001");
  assert.equal(uno.formato, "Grapa");
  assert.equal(
    (await buscarCodigo("9773081287004 00001", "comic")).titulo,
    uno.titulo,
  );
  const serie = await buscarCodigo("9773081287004", "comic");
  assert.deepEqual(serie.opciones, buscarLocal("9773081287004"));
  assert(serie.opciones.length >= 22);
});
test("Novelas, grapas y editoriales españolas conservan la portada sin guardar URLs privadas", async () => {
  const { imagenComic, datosComic } = await import("../pasaporte/comics.mjs");
  const novelas = buscarLocal("Star Wars novelas");
  assert(novelas.length >= 83);
  assert(novelas.every((f) => f.codigo && f.editorial === "Planeta Cómic"));
  assert.equal(
    buscarLocal("978-84-1112-143-9")[0].titulo,
    "Star Wars Doctora Aphra (novela)",
  );
  assert(buscarLocal("Star Wars grapas").length >= 150);
  for (const editorial of [
    "Yermo Ediciones",
    "Norma Editorial",
    "Planeta Cómic",
  ]) {
    const ediciones = buscarLocal(editorial).filter(
      (f) => f.editorial === editorial,
    );
    assert(ediciones.length > 400);
    const f =
      ediciones.find((f) => f.referencia && !f.codigo && f.portada) ||
      ediciones[0];
    const datos = datosComic(f);
    assert(!datos.portada && !datos.url);
    assert.equal(imagenComic(datos), f.portada);
  }
  assert.equal(
    imagenComic({ referencia: "javascript:alert(1)", codigo: "" }),
    "",
  );
});
test("Los créditos adicionales exigen el ISBN y no se toma el autor de un resultado genérico", async (t) => {
  const { consultarCreditos } = await import("../pasaporte/codigos.mjs");
  const peticiones = [];
  t.mock.method(globalThis, "fetch", async (url) => {
    peticiones.push(url);
    return Response.json(
      url.includes("openlibrary")
        ? {}
        : {
            items: [
              { volumeInfo: { title: "Otra edición", authors: ["Nombre"] } },
            ],
          },
    );
  });
  assert.equal(await consultarCreditos("977308128700400001"), null);
  assert.equal(peticiones.length, 0);
  assert.equal(await consultarCreditos("9788411014274"), null);
  assert(
    peticiones.length === 2 &&
      peticiones.every((u) => u.includes("9788411014274")),
  );
});
test("Una búsqueda bibliográfica de Civil War evita los libros de historia", async (t) => {
  t.mock.method(globalThis, "fetch", async (url) =>
    Response.json(
      url.includes("openlibrary")
        ? {}
        : {
            items: [
              {
                volumeInfo: {
                  title: "The Civil War",
                  publisher: "Vintage Books",
                },
              },
              {
                volumeInfo: { title: "Civil War", publisher: "Marvel Comics" },
              },
            ],
          },
    ),
  );
  assert.deepEqual(
    (await buscarLibros("civil war")).map((f) => f.editorial),
    ["Marvel Comics"],
  );
});

test("Las grapas se pueden buscar por artista y por las dos numeraciones", () => {
  const x = buscarLocal("Excepcional Patrulla-X 01")[0];
  assert.equal(x.codigo, "977293897000700001");
  assert(buscarLocal("carmen carnero").includes(x));
  assert.equal(buscarLocal("9772938970007").length, 13);
  const t = buscarLocal("Trinity 1")[0];
  assert.equal(t.codigo, "977308180900800001");
  assert(buscarLocal("belen ortega").includes(t));
  assert(t.creditos.some(([n, rol]) => n === "Belén Ortega" && rol === "Dibujo"));
  for (const [n, legado] of [["07", 189], ["08", 190]]) {
    const [normal, otra] = buscarLocal("Los 4 Fantásticos " + n);
    assert.equal(normal.codigo, "9773012943009000" + n);
    assert.equal(buscarLocal("Los Cuatro Fantasticos " + legado)[0], normal);
    assert.match(otra.titulo, /alternativa/);
    assert.notEqual(normal.codigo, otra.codigo);
    assert(normal.creditos.some(([n]) => n === "Humberto Ramos"));
  }
  assert.equal(buscarLocal("Especial Trajes de Baño Marvel Rivals")[0].codigo, "9791370132804");
});

test("Al abrir grapas antiguas se recuperan los créditos por edición sin cambiar firmas ni sobrescribir correcciones", async () => {
  const { completarEdicion, datosComic } = await import("../pasaporte/comics.mjs");
  const antigua = { codigo: "977293897000700001", creditos: [], otrasFirmas: ["Mi firma"] };
  const actual = completarEdicion(antigua);
  assert(actual.creditos.some(([n]) => n === "Carmen Carnero"));
  assert.deepEqual(actual.otrasFirmas, antigua.otrasFirmas);
  assert.deepEqual(antigua.creditos, []);
  assert.equal(completarEdicion({ referencia: "m167531" }).creditos[0][0], "Belén Ortega");
  assert.deepEqual(completarEdicion({ ...antigua, codigo: "9772938970007" }).creditos, []);
  assert.deepEqual(completarEdicion({ ...antigua, codigo: "9772938970007", referencia: "m162712" }).creditos, []);
  const propia = { ...antigua, creditos: [["Carmen Carnero", "Mi crédito"]] };
  const combinada = completarEdicion(propia);
  assert.deepEqual(combinada.creditos.filter(([n]) => n === "Carmen Carnero"), propia.creditos);
  assert.deepEqual(completarEdicion(datosComic({ ...antigua, creditosEditados: true })).creditos, []);
});

test("Se puede añadir a mano a una persona aunque falte la ficha editorial", async () => {
  const { sugerenciasCredito } = await import("../pasaporte/codigos.mjs");
  assert(sugerenciasCredito("belen ort").includes("Belén Ortega"));
  assert(sugerenciasCredito("Carnero").includes("Carmen Carnero"));
  assert.deepEqual(sugerenciasCredito("a"), []);
});

test("Las exclusivas de Málaga se encuentran por evento, título y artista sin asignar firmas", async () => {
  const { claveComic, datosComic, imagenComic } = await import("../pasaporte/comics.mjs");
  const exclusivas = buscarLocal("SDCC Málaga 2026");
  assert(exclusivas.length >= 7);
  for (const q of ["Comic-Con Malaga 2026", "SDCCM", "exclusivas Málaga", "San Diego Comic Con Málaga"]) {
    const refs = buscarLocal(q).map(f => f.referencia);
    assert(exclusivas.every(f => refs.includes(f.referencia)));
  }
  const claves = new Set();
  for (const f of exclusivas) {
    const guardada = datosComic(f);
    assert(!guardada.portada && !guardada.firma && !guardada.firmada && !guardada.evento);
    assert(f.portada);
    assert.equal(imagenComic(guardada), f.portada);
    assert.equal(claveComic(guardada), claveComic(f));
    claves.add(claveComic(f));
    if (f.codigo) {
      assert.equal(normalizarCodigo(f.codigo, "comic"), f.codigo);
      assert.equal(buscarLocal(f.codigo)[0], f);
    }
  }
  assert.equal(claves.size, exclusivas.length);
  for (const [titulo, artista, codigo] of [
    ["La sombra de Maul", "Luis Guerrero", "9791388102677"],
    ["El Zorro la era oscura", "Jorge Fornés", "9791388484131"],
  ]) {
    const especial = buscarLocal(titulo + " SDCC")[0];
    const normal = buscarLocal(codigo)[0];
    assert(buscarLocal(artista + " Málaga").includes(especial));
    assert(buscarLocal(titulo).includes(normal));
    assert.notEqual(claveComic(especial), claveComic(normal));
    assert.notEqual(imagenComic(especial), imagenComic(normal));
  }
  assert.equal(buscarLocal("Street Fighter Valiant Málaga")[0].editorial, "Moztros");
  assert.equal(buscarLocal("Bjorn Barends Maul portada exclusiva")[0].referencia, "x-sdcc26-maul");
  assert.equal(claveComic({ referencia: "p457897" }), claveComic(buscarLocal("9791388102677")[0]));
});

test("Norma incluye artistas seleccionables y Helen de Wyndhorn conserva las firmas anteriores", async t => {
  const { completarEdicion, datosComic } = await import("../pasaporte/comics.mjs");
  const norma = buscarLocal("Norma Editorial").filter(f => f.editorial === "Norma Editorial");
  assert(norma.length >= 1559);
  for (const f of norma) {
    assert(f.creditos.length > 0, f.titulo);
    for (const [nombre, rol] of f.creditos) {
      assert(nombre && rol && nombre.length <= 100, f.titulo);
      assert.doesNotMatch(nombre, /^(varios( autores| artistas)?|vv\.?\s*aa\.?|otros)$/i);
    }
  }
  t.mock.method(globalThis, "fetch", () => assert.fail("Debe bastar el catálogo local"));
  const codigo = "9788467975512";
  const helen = await buscarCodigo(codigo, "comic");
  const equipo = [["Tom King", "Guion"], ["Bilquis Evely", "Dibujo"], ["Matheus Lopes", "Color"]];
  assert.deepEqual(helen.creditos, equipo);
  assert(!helen.firma && !helen.firmada);
  assert.equal(buscarLocal("Helen Bilquis Evely")[0].codigo, codigo);
  for (const origen of [{ codigo }, { referencia: helen.referencia }]) {
    const anterior = datosComic({ ...origen, creditos: [], otrasFirmas: ["Tom King"] });
    const ficha = completarEdicion(anterior);
    assert.deepEqual(ficha.creditos, equipo);
    assert.deepEqual(ficha.otrasFirmas, ["Tom King"]);
    assert.deepEqual(anterior.creditos, []);
    assert.deepEqual(completarEdicion(ficha).creditos, equipo);
    assert.deepEqual(completarEdicion({ ...anterior, creditosEditados: true }).creditos, []);
  }
});

test("Las antologías de Norma guardan las firmas y correcciones sin recortar el equipo", async () => {
  const { completarEdicion, datosComic, paraGuardarComic } = await import("../pasaporte/comics.mjs");
  for (const titulo of ["BCN Noire", "Tales from the End of the World"]) {
    const [f] = buscarLocal(titulo + " Natacha Bustos");
    const edicion = datosComic(f);
    assert(edicion.creditos.findIndex(([n]) => n === "Natacha Bustos") >= 32);
    const guardada = paraGuardarComic(edicion);
    assert(guardada.creditos.length <= 32);
    assert.deepEqual(completarEdicion(guardada).creditos, f.creditos);
    const [quitado] = edicion.creditos.shift();
    edicion.creditosEditados = true;
    edicion.creditos.push(["Crédito manual", "Traducción"]);
    edicion.otrasFirmas.push("Natacha Bustos");
    const recuperada = completarEdicion(paraGuardarComic(edicion));
    assert(!recuperada.creditos.some(([n]) => n === quitado));
    assert(recuperada.creditos.some(([n]) => n === "Crédito manual"));
    assert.deepEqual(recuperada.otrasFirmas, ["Natacha Bustos"]);
    assert.equal(recuperada.creditos.length, f.creditos.length);
    assert.deepEqual(completarEdicion(paraGuardarComic(recuperada)).creditos, recuperada.creditos);
  }
});
