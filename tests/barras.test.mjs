import test from "node:test";
import assert from "node:assert/strict";
import {
  buscarCodigo,
  decodificar,
  plausible,
  votar,
} from "../pasaporte/codigos.mjs";

// Codificador EAN-13 mínimo para fabricar imágenes de prueba sin cámara.
const L = [
  "0001101",
  "0011001",
  "0010011",
  "0111101",
  "0100011",
  "0110001",
  "0101111",
  "0111011",
  "0110111",
  "0001011",
];
const R = L.map((c) => [...c].map((b) => (b === "1" ? "0" : "1")).join(""));
const G = R.map((c) => [...c].reverse().join(""));
const PARIDAD = [
  "LLLLLL",
  "LLGLGG",
  "LLGGLG",
  "LLGGGL",
  "LGLLGG",
  "LGGLLG",
  "LGGGLL",
  "LGLGLG",
  "LGLGGL",
  "LGGLGL",
];
function modulos(codigo) {
  const d = [...codigo].map(Number);
  const izq = d
    .slice(1, 7)
    .map((n, i) => (PARIDAD[d[0]][i] === "L" ? L[n] : G[n]));
  return (
    "101" +
    izq.join("") +
    "01010" +
    d
      .slice(7)
      .map((n) => R[n])
      .join("") +
    "101"
  );
}
function pixeles(codigo, w, h) {
  const m = codigo.length > 18 ? codigo : modulos(codigo),
    total = m.length + 20;
  const datos = new Uint8ClampedArray(w * h * 4).fill(255);
  for (let x = 0; x < w; x++) {
    const k = Math.floor((x / w) * total) - 10;
    if (k >= 0 && k < m.length && m[k] === "1")
      for (let y = 0; y < h; y++)
        datos.fill(0, (y * w + x) * 4, (y * w + x) * 4 + 3);
  }
  return datos;
}
// Lienzo falso: cada getImageData "fotografía" el siguiente código de la lista.
function simular(secuencia) {
  let n = 0;
  globalThis.document = {
    createElement: () => ({
      width: 1,
      height: 1,
      getContext: () => ({
        fillRect() {},
        translate() {},
        rotate() {},
        drawImage() {},
        getImageData(_x, _y, w, h) {
          const codigo = secuencia[Math.min(n++, secuencia.length - 1)];
          return {
            width: w,
            height: h,
            data: codigo
              ? pixeles(codigo, w, h)
              : new Uint8ClampedArray(w * h * 4).fill(255),
          };
        },
      }),
    }),
  };
  return () => n;
}
const foto = { naturalWidth: 3000, naturalHeight: 2000 };

test("El codificador de prueba produce imágenes que el lector entiende", async () => {
  simular(["9788491674313"]);
  assert.equal(await decodificar(foto), "9788491674313");
});
test("Solo se aceptan prefijos de ISBN, revistas y UPC: una lectura con dígito de control válido pero prefijo imposible se descarta", async () => {
  assert.equal(plausible("9788491674313"), true);
  assert.equal(plausible("9771699150001"), true);
  assert.equal(plausible("0889698835886"), true);
  assert.equal(plausible("6788081674313"), false);
  simular(["6788081674313"]);
  assert.equal(await decodificar(foto), "");
  assert.equal(await decodificar(foto, true), "");
});
test("Dos lecturas contradictorias sin refuerzo no se aceptan; con refuerzo gana la repetida", async () => {
  simular(["9788491674313", "9781401245252", null]);
  assert.equal(await decodificar(foto), "");
  simular(["9788491674313", "9781401245252", "9781401245252", "9781401245252"]);
  assert.equal(await decodificar(foto), "9781401245252");
});
test("En directo se devuelve la primera lectura válida y no se sigue buscando", async () => {
  const intentos = simular([null, "9788491674313"]);
  assert.equal(
    await decodificar({ videoWidth: 1280, videoHeight: 720 }, true),
    "9788491674313",
  );
  assert.equal(intentos(), 2);
});
test("Una imagen sin código devuelve vacío y respeta el presupuesto de tiempo", async () => {
  simular([null]);
  assert.equal(await decodificar(foto, false, { presupuesto: 0 }), "");
  assert.equal(await decodificar({ naturalWidth: 0, naturalHeight: 0 }), "");
});
test("La confirmación admite repeticiones no consecutivas dentro de la ventana", () => {
  const h = [];
  assert.equal(votar(h, "9788491674313", 0), false);
  assert.equal(votar(h, "", 300), false);
  assert.equal(votar(h, "9781401245252", 600), false);
  assert.equal(votar(h, "9788491674313", 900), true);
  const lejos = [];
  assert.equal(votar(lejos, "9788491674313", 0), false);
  assert.equal(votar(lejos, "9788491674313", 3000), false);
});

const isbn = "9781401245252",
  openLibrary =
    "https://openlibrary.org/api/books?bibkeys=ISBN:" +
    isbn +
    "&format=json&jscmd=data",
  google =
    "https://www.googleapis.com/books/v1/volumes?q=isbn:" +
    isbn +
    "&maxResults=1&fields=items(volumeInfo(title,subtitle,industryIdentifiers,authors,publisher,publishedDate,pageCount,language))";
function servicios(t, { ol, gb }) {
  const llamadas = [];
  t.mock.method(globalThis, "fetch", async (url, opciones) => {
    llamadas.push(String(url));
    assert.equal(opciones.credentials, "omit");
    assert.equal(opciones.referrerPolicy, "no-referrer");
    const r = String(url) === openLibrary ? ol : gb;
    if (typeof r === "number") return new Response("", { status: r });
    return Response.json(r);
  });
  return llamadas;
}
test("Si Open Library no tiene el ISBN, se consulta Google Books con el ISBN solo", async (t) => {
  const llamadas = servicios(t, {
    ol: {},
    gb: { items: [{ volumeInfo: { title: "Batman", subtitle: "Año uno" } }] },
  });
  const ficha = await buscarCodigo(isbn, "comic");
  assert.equal(ficha.titulo, "Batman · Año uno");
  assert.match(ficha.fuente, /Google Books/);
  assert.deepEqual(llamadas, [openLibrary, google]);
});
test("Una caída de un servicio no impide la ficha; solo falla si caen los dos", async (t) => {
  servicios(t, {
    ol: 500,
    gb: { items: [{ volumeInfo: { title: "Watchmen" } }] },
  });
  assert.equal((await buscarCodigo(isbn, "comic")).titulo, "Watchmen");
  t.mock.restoreAll();
  servicios(t, { ol: {}, gb: {} });
  assert.equal(await buscarCodigo(isbn, "comic"), null);
  t.mock.restoreAll();
  servicios(t, { ol: 429, gb: {} });
  assert.equal(await buscarCodigo(isbn, "comic"), null);
  t.mock.restoreAll();
  servicios(t, { ol: 500, gb: 429 });
  await assert.rejects(buscarCodigo(isbn, "comic"));
});

test("Google Books no sustituye el tomo por otro ISBN", async (t) => {
  servicios(t, {
    ol: {},
    gb: {
      items: [
        {
          volumeInfo: {
            title: "Otra edición",
            industryIdentifiers: [{ identifier: "9788491674313" }],
          },
        },
      ],
    },
  });
  assert.equal(await buscarCodigo(isbn, "comic"), null);
});

test("Al cancelar la consulta en curso no se contacta con otra fuente", async (t) => {
  const control = new AbortController();
  const peticiones = t.mock.method(
    globalThis,
    "fetch",
    (_, { signal }) =>
      new Promise((_, reject) =>
        signal.addEventListener("abort", () => reject(signal.reason)),
      ),
  );
  const consulta = buscarCodigo(isbn, "comic", control.signal);
  control.abort();
  await assert.rejects(consulta, { name: "AbortError" });
  assert.equal(peticiones.mock.callCount(), 1);
});

test("El lector distingue dos grapas con idéntico UPC y suplemento EAN-5 diferente", async () => {
  // Paridad EAN-5 para 04011 y 04021. Se incluye el espacio entre las dos etiquetas.
  for (const [numero, paridad] of [
    ["04011", "LGLLG"],
    ["04021", "LGLGL"],
  ]) {
    const extension = [...numero]
      .map((n, i) => (paridad[i] === "L" ? L : G)[n])
      .join("01");
    const barras = modulos("0759606209170") + "0000000001011" + extension;
    simular([barras]);
    assert.equal(
      await decodificar({ width: 840, height: 200 }, false, { tipo: "comic" }),
      "0759606209170" + numero,
    );
  }
});
