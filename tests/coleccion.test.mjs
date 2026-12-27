import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  juego,
  secciones,
  duplicada,
  rareza,
  anteriores,
  detallesFirma,
  autor,
  tieneFirma,
} from "../pasaporte/coleccion.mjs";
import {
  leerFicha,
  precioSWU,
  resumen,
  valorColeccion,
} from "../pasaporte/mercado.mjs";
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
  for (const orden of ["az", "autor", "rareza", "antiguas"])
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

import {
  admitePrecio,
  cotizarFoto,
  referencias,
} from "../pasaporte/cotizacion.mjs";
const brook = {
  tipo: "carta",
  obra: "One Piece · The Dominance of God",
  titulo: "Brook",
  firma: "Ryuda",
  id: 42,
};
test("Las cartas antiguas sin versión se filtran y comparan como normales", () => {
  assert.equal(secciones([brook], { variante: "normal" })[0][1][0], brook);
  assert(duplicada({ ...brook, id: null, variante: "normal" }, [brook]));
  assert(!duplicada({ ...brook, id: null, variante: "especial" }, [brook]));
  assert(admitePrecio(brook));
  assert(!admitePrecio({ ...brook, mercado: "op:732999:normal" }));
});
test("Las fotos recuperan el precio básico de su edición sin mezclar promociones, foil o juegos", async (t) => {
  const archivo = (n) =>
    JSON.parse(
      readFileSync(new URL("../pasaporte/" + n + ".json", import.meta.url)),
    );
  const artistas = archivo("artistas");
  const precios = archivo("precios");
  const gunko = { ...brook, titulo: "Saint Gunko", firma: "" };
  assert(referencias(gunko, artistas).length > 1);
  t.mock.method(globalThis, "fetch", async (url) => {
    const ruta = new URL(url).pathname;
    let data;
    if (ruta.endsWith("/precios.json")) data = precios;
    else if (ruta.endsWith("/artistas.json")) data = artistas;
    else if (ruta.endsWith("/magic.json")) data = archivo("magic");
    else {
      assert.match(ruta, /^\/cards\/tmt\/(16|29)$/);
      data = {
        set: "tmt",
        collector_number: ruta.split("/").pop(),
        lang: "en",
        finishes: ["foil", "nonfoil"],
        cardmarket_id: 321,
        prices: { eur: "0.15", eur_foil: "2.00" },
      };
    }
    return { ok: true, json: async () => data };
  });
  assert.equal((await cotizarFoto(gunko)).f, undefined);
  const bentham = {
    ...brook,
    titulo: "Mr.2.Bon.Kurei(Bentham)",
    firma: "Misa Matoki",
    codigo: "OP18-049",
  };
  const { f: base, soloPrecio } = await cotizarFoto(bentham);
  assert.equal(base.ref, "op:732600:foil");
  assert.equal(
    base.foto,
    "https://en.onepiece-cardgame.com/images/cardlist/card/OP18-049.png",
  );
  assert(!soloPrecio);
  // Al reabrir la pieza ya no tenemos el código temporal de la lectura.
  for (const codigo of ["OP18-049_p1", undefined]) {
    const alternativa = await cotizarFoto({
      ...bentham,
      codigo,
      autor: "Sunohara",
      firma: "",
      variante: "especial",
    });
    assert(!alternativa.f);
    assert.equal(
      alternativa.imagen.foto,
      "https://en.onepiece-cardgame.com/images/cardlist/card/OP18-049_p1.png",
    );
    assert.equal(alternativa.codigoOP, "OP18-049");
  }
  const porFoto = await cotizarFoto(
    { ...bentham, codigo: undefined, firma: "" },
    async (ids) => ids.find((id) => id.endsWith("_p1")),
  );
  assert.equal(porFoto.imagen.codigo, "OP18-049_p1");
  assert(!porFoto.f);
  assert.equal(
    (await cotizarFoto({ ...gunko, codigo: "OP18-084" })).f.codigo,
    "OP18-084",
  );
  const zoro = { ...brook, titulo: "Roronoa Zoro", firma: "" };
  const sinFoto = await cotizarFoto(zoro);
  assert(!sinFoto.f);
  assert.deepEqual(sinFoto.posibles.map((f) => f.codigo).sort(), [
    "OP18-017",
    "OP18-092",
  ]);
  for (const [codigo, pid] of [
    ["OP18-017", 722652],
    ["OP18-092", 724684],
  ]) {
    const porFoto = await cotizarFoto(zoro, async (ids) => {
      assert(ids.includes(codigo));
      return codigo;
    });
    assert.equal(porFoto.f.codigo, codigo);
    assert.equal(porFoto.f.ref, "op:" + pid + ":normal");
  }
  assert(!(await cotizarFoto(zoro, async () => "OP18-065")).f);
  assert(
    !(
      await cotizarFoto(
        { ...zoro, variante: "especial" },
        async () => "OP18-092",
      )
    ).f,
  );

  assert.equal(
    (await cotizarFoto({ ...brook, variante: "especial" })).f,
    undefined,
  );
  for (const [titulo, firma, id] of [
    ["Brook", "Ryuda", 732999],
    ["Mr. Prince", "Yoichi Amano", 732975],
    ["Saint Gunko", "Hoshi Rusk", 732996],
    ["Saint Gunko", "Sunohara", 732985],
    ["Roronoa Zoro", "phima", 722652],
  ]) {
    const { f } = await cotizarFoto({ ...brook, titulo, firma });
    assert.equal(f.ref.split(":")[1], String(id));
    assert(f.normal);
  }
  for (const [titulo, n] of [
    ["April 0 Neil, hacktivista", 29],
    ["Leonardo, líder de azul", 16],
  ]) {
    const { f } = await cotizarFoto({
      tipo: "carta",
      obra: "Magic · Teenage Mutant Ninja Turtles",
      titulo,
    });
    assert.equal(f.codigo, "TMT " + n);
    assert.equal(f.precio.eur, 0.15);
  }
});

test("Avisa entre foto, alta manual y enlace sin confundir juegos ni versiones", () => {
  const manual = { tipo: "carta", titulo: "Mr. Prince", obra: "One Piece" };
  const enlace = {
    ...manual,
    titulo: "Mr.Prince",
    obra: "One Piece · OP18: The Dominance of God",
    mercado: "op:732975:normal",
  };
  assert(duplicada(manual, [enlace]));
  assert(duplicada({ ...manual, obra: brook.obra }, [enlace]));
  assert(
    !duplicada({ ...manual, obra: "One Piece · Otra expansión" }, [enlace]),
  );
  assert(!duplicada({ ...manual, obra: "Magic" }, [enlace]));
  assert(!duplicada({ ...manual, variante: "especial" }, [enlace]));
  assert(
    !duplicada({ ...manual, titulo: "Carta · Sin identificar" }, [
      { ...manual, titulo: "Carta · Sin identificar" },
    ]),
  );
});

test("Valora cada ejemplar una vez, con independencia de las firmas, y evita ediciones dudosas", () => {
  const sumar = valorColeccion();
  const fecha = new Date().toISOString();
  const base = { normal: true },
    firmada = { ...brook, firmada: true, firmaExtra: "Otra persona" };
  const usd = { fecha, usd: 3, cambio: [fecha, 1.2] };
  const una = sumar(firmada, base, usd);
  assert.equal(una.total.replaceAll(" ", " "), "2,50 €");
  sumar(brook, base, usd);
  sumar(brook, base, { fecha, eur: 1.04 });
  sumar(brook, base, { fecha: "2020-04-04", eur: 5 });
  sumar(brook, base, null);
  sumar({ ...brook, variante: "especial" }, base, usd);
  const r = sumar(brook, base, { fecha, usd: 1, cambio: ["2020-01-01", 2] });
  assert.equal(r.valoradas, 4);
  assert.equal(r.revisadas, 7);
  assert.match(r.total, /6,04.*€.*[+].*1,00.*US/);
  const vacia = valorColeccion()(brook, base, { fecha, eur: 0 });
  assert.equal(vacia.total, "");
  assert.equal(vacia.valoradas, 0);
});
test("Una firma de reparto no sustituye al ilustrador ni impide buscar la otra", () => {
  const p = {
    ...carta,
    autor: "David Buisán",
    firma: "Felicity Jones",
    rolFirma: "actor",
    firmada: false,
    rolExtra: "ilustrador",
    firmaExtra: "David Buisán",
  };
  assert(tieneFirma(p));
  assert.equal(autor(p), "David Buisán");
  assert.equal(
    autor({ ...p, autor: null, firmaExtra: null, rolExtra: null }),
    "",
  );
  for (const estado of ["firmada", "pendiente"])
    assert.equal(secciones([p], { estado })[0][1].length, 1);
  const textos = detallesFirma(p).join(" ");
  assert.match(textos, /Pendiente.*Actor o actriz.*Felicity Jones/);
  assert.match(textos, /Firma.*Ilustrador.*David Buisán/);
  assert.equal(textos.split("David Buisán").length, 2);
  assert.equal(detallesFirma({ ...brook, autor: "Ryuda" }).length, 1);
  assert.equal(
    secciones([{ ...p, firmada: true }], { estado: "pendiente" }).length,
    0,
  );
});
