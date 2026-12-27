import { cargarSWU } from "./swu.mjs?v=23";
import { cargarArtistas } from "./artistas.mjs?v=23";

// La guía se actualiza sin tener que volver a desplegar GitHub Pages.
const guia =
  "https://raw.githubusercontent.com/lacantinadetatooine/la-senda-friki/main/pasaporte/precios.json";
const scryfall = "https://api.scryfall.com/cards/";
const tcgdex = "https://api.tcgdex.net/v2/en/cards/";
const tcg = (id) => "https://www.tcgplayer.com/product/" + Number(id);
const cm = (id) =>
  "https://www.cardmarket.com/es/Magic/Products?idProduct=" + Number(id);
const memoria = new Map();
let turno = 0;
async function json(url) {
  const ahora = Date.now();
  const previo = memoria.get(url);
  if (previo?.hasta > ahora) return previo.datos;
  const datos = (async () => {
    if (url.startsWith(scryfall)) {
      const espera = Math.max(0, turno - ahora);
      turno = ahora + espera + 160;
      await new Promise((ok) => setTimeout(ok, espera));
    }
    const r = await fetch(url, {
      signal: AbortSignal.timeout(11000),
      credentials: "omit",
      referrerPolicy: "no-referrer",
      cache: "no-cache",
      headers: { Accept: "application/json" },
    });
    if (!r.ok) throw Error("Referencia no disponible");
    return r.json();
  })();
  memoria.set(url, { hasta: ahora + 3600000, datos });
  try {
    return await datos;
  } catch (e) {
    memoria.delete(url);
    throw e;
  }
}
export async function cargarPrecios() {
  return json(guia)
    .catch(() => json(new URL("./precios.json", import.meta.url).href))
    .catch(() => null);
}
const codigoOP = /^(?:(?:OP|ST|EB|PRB)\d{2}|P)-\d{3}(?:_p\d+)?$/i;
const codigoPokemon = /^[a-z0-9.]{1,20}-[a-z0-9.]{1,15}$/i;
const mtg =
  /^([a-z0-9]{2,8})\/([a-z0-9-]{1,15})(?:\/(en|es|fr|de|it|pt|ja|ko|ru|zhs|zht|ph))?$/i;

// Nunca se descarga la URL que pega la persona. Solo se extraen claves
// que permiten consultar un catálogo conocido o una ruta de API fija.
export function leerFicha(texto) {
  try {
    const u = new URL(texto.trim());
    if (u.protocol !== "https:" || u.username || u.password || u.port)
      return null;
    const h = u.hostname.replace(/^www\./, ""),
      p = u.pathname.replace(/\/$/, "");
    const q = u.searchParams;
    let m;
    if (
      h === "tcgplayer.com" &&
      (m = p.match(/^\/product\/(\d{1,10})(?:\/|$)/))
    )
      return { juego: "tcg", id: Number(m[1]) };
    if (
      h === "cardmarket.com" &&
      /^\/[a-z]{2}\/Magic\/Products$/i.test(p) &&
      /^\d{1,10}$/.test(q.get("idProduct"))
    )
      return { juego: "mtg", id: "cardmarket/" + q.get("idProduct") };
    if (h === "scryfall.com" || h === "api.scryfall.com") {
      m = p.match(/^\/cards?\/([^/]+)\/([^/]+)(?:\/([a-z]{2,3}))?(?:\/|$)/i);
      if (m) {
        const id = m.slice(1).filter(Boolean).join("/").toLowerCase();
        if (mtg.test(id)) return { juego: "mtg", id };
      }
    }
    if (h === "gatherer.wizards.com") {
      if (/^\d{1,10}$/.test(q.get("multiverseid")))
        return { juego: "mtg", id: "multiverse/" + q.get("multiverseid") };
      m = p.match(
        /^\/([a-z0-9]{2,8})\/([a-z]{2})(?:-[a-z]{2})?\/([a-z0-9-]{1,15})(?:\/|$)/i,
      );
      if (m)
        return {
          juego: "mtg",
          id: (m[1] + "/" + m[3] + "/" + m[2]).toLowerCase(),
        };
    }
    if (
      [
        "en.onepiece-cardgame.com",
        "asia-en.onepiece-cardgame.com",
        "onepiece-cardgame.com",
      ].includes(h)
    ) {
      const code =
        p.match(/\/cardlist\/card\/([^/]+)\.png$/i)?.[1] ||
        u.hash.slice(1) ||
        q.get("freewords") ||
        q.get("cardNo");
      if (codigoOP.test(code))
        return { juego: "op", id: code.split("_")[0].toUpperCase() };
    }
    if (
      [
        "tcgdex.net",
        "api.tcgdex.net",
        "tcgdex.dev",
        "pokemontcg.io",
        "api.pokemontcg.io",
        "pkmncards.com",
      ].includes(h)
    ) {
      const id = p.split("/").pop();
      if (codigoPokemon.test(id)) return { juego: "pkm", id };
    }
    if (
      [
        "pokemon.com",
        "cards.pokemon.com",
        "images.pokemontcg.io",
        "assets.tcgdex.net",
        "tcgdex.net",
        "pokemontcg.io",
      ].includes(h)
    ) {
      m = p.match(
        /\/([a-z0-9.]{2,20})\/(?:[a-z]{2}\/)?([a-z0-9]{1,15})(?:_hi)?(?:\.png|\/(?:high|low)\.(?:webp|png))?$/i,
      );
      if (m) {
        const id = m[1].toLowerCase() + "-" + m[2];
        if (codigoPokemon.test(id)) return { juego: "pkm", id };
      }
    }
  } catch {}
  return null;
}
const importe = (n) =>
  Number.isFinite(Number(n)) && Number(n) > 0 ? Number(n) : null;
function mercadoTCG(id, acabado, precio, fecha, cambio) {
  const enlace =
    tcg(id) + (acabado ? "?Printing=" + encodeURIComponent(acabado) : "");
  return {
    fuente: "TCGplayer",
    enlace,
    usd: importe(precio),
    fecha,
    cambio,
    acabado,
  };
}
export function precioSWU(f, d) {
  const fila = d?.swu[f.ref];
  return fila ? mercadoTCG(...fila.slice(0, 3), d.fecha, d.cambio) : null;
}
const porArtista = new WeakMap();
export function opcionesOP(d, id, artistas) {
  const base = artistas?.op?.[id]?.[0];
  const op = artistas?.op || {};
  if (!porArtista.has(op)) {
    const indice = new Map();
    for (const [k, fila] of Object.entries(op)) {
      const clave = k.split("_")[0];
      if (!indice.has(clave)) indice.set(clave, []);
      indice.get(clave).push(fila[1]);
    }
    porArtista.set(op, indice);
  }
  const dibujos = porArtista.get(op).get(id) || [];
  const creditos = new Set(dibujos);
  return (d.op[id] || []).map(
    ([pid, nombre, grupo, acabado, valor, rareza]) => {
      const precio = mercadoTCG(pid, acabado, valor, d.fecha, d.cambio);
      // Una promo de lanzamiento puede compartir nombre y acabado con la básica.
      const serie = d.series[grupo];
      const especial =
        /release event|pre-?release|tournament|promotion cards|championship|anniversary/i.test(
          serie,
        ) ||
        /\([^)]*\b(?:parallel|alt(?:ernate)?[ -]art|full art|pandaman art|wanted poster|box topper|gold stamped|TR|manga|anniversary|promo|special|champion|treasure|winner|premium|SP)\b/i.test(
          nombre,
        );
      const deSerie =
        codigoOP.test(id) &&
        !id.includes("_") &&
        serie.split(":")[0].replace(/([A-Z]+)-(\d+)/g, "$1$2") ===
          id.split("-")[0];
      let firma = creditos.size === 1 ? dibujos[0] || "" : "";
      // El código de Bandai identifica la ilustración base. Solo existe
      // correspondencia inequívoca de la paralela si hay una de cada.
      if (deSerie && !especial) firma = op[id]?.[1] || firma;
      else if (
        deSerie &&
        dibujos.length === 2 &&
        d.op[id].length === 2 &&
        d.op[id].every((x) => x[2] === grupo) &&
        /\((?:TR|alternate art|parallel)\)/i.test(nombre)
      )
        firma = op[id + "_p1"]?.[1] || firma;
      return {
        ref: "op:" + pid + ":" + (acabado.toLowerCase() || "base"),
        juego: "One Piece",
        rareza,
        titulo: base || nombre.split(" (")[0],
        sub: nombre,
        codigo: id,
        coleccion: serie,
        version: acabado || "Sin acabado",
        normal: !especial,
        firma,
        foto:
          deSerie && !especial
            ? "https://en.onepiece-cardgame.com/images/cardlist/card/" +
              id +
              ".png"
            : "https://tcgplayer-cdn.tcgplayer.com/product/" +
              Number(pid) +
              "_400w.jpg",
        enlace: tcg(pid),
        precio,
      };
    },
  );
}
async function opcionesMagic(id, d) {
  const carta = await json(scryfall + id);
  const clave = carta.set + "/" + carta.collector_number;
  if (!mtg.test(clave)) return [];
  let mercado = carta;
  if (carta.lang !== "en") {
    const en = await json(scryfall + clave).catch(() => null);
    if (
      en &&
      en.oracle_id === carta.oracle_id &&
      en.illustration_id === carta.illustration_id
    )
      mercado = en;
  }
  const ruta = clave + "/" + carta.lang;
  const foto = (carta.image_uris || carta.card_faces?.[0]?.image_uris)?.normal;
  return carta.finishes
    .filter((k) => ["nonfoil", "foil", "etched"].includes(k))
    .map((k) => {
      const sufijo = k === "nonfoil" ? "" : "_" + k;
      const eur = importe(mercado.prices?.["eur" + sufijo]);
      const pid =
        k === "etched" ? mercado.tcgplayer_etched_id : mercado.tcgplayer_id;
      const acabado = { nonfoil: "Normal", foil: "Foil", etched: "Etched" }[k];
      const fecha = new Date().toISOString();
      const precio =
        mercado.cardmarket_id && eur
          ? {
              fuente: "Cardmarket",
              enlace: cm(mercado.cardmarket_id),
              eur,
              fecha,
              acabado,
            }
          : pid
            ? mercadoTCG(
                pid,
                acabado,
                mercado.prices?.["usd" + sufijo],
                fecha,
                d?.cambio,
              )
            : null;
      if (precio) precio.consulta = true;
      return {
        juego: "Magic",
        oraculo: carta.oracle_id,
        rareza: carta.rarity,
        ref: "mtg:" + ruta.replaceAll("/", ":") + ":" + k,
        codigo: clave.replace("/", " ").toUpperCase(),
        titulo: carta.printed_name || carta.name,
        coleccion: carta.set_name,
        firma: carta.artist || "",
        normal: k === "nonfoil",
        version: acabado,
        foto: foto?.startsWith("https://cards.scryfall.io/") ? foto : "",
        enlace: "https://scryfall.com/card/" + ruta,
        precio,
      };
    });
}
async function opcionesPokemon(id, d) {
  let c;
  try {
    c = await json(tcgdex + id);
  } catch (e) {
    const alt = id
      .replace(/^sv(\d)-/i, "sv0$1-")
      .replace(/^(sv\d\d-)(\d{1,2})$/i, (_, s, n) => s + n.padStart(3, "0"));
    if (alt === id) throw e;
    c = await json(tcgdex + alt);
  }
  if (!codigoPokemon.test(c.id)) return [];
  const t = c.pricing?.tcgplayer;
  const filas = Object.entries(t || {}).filter(
    ([k, v]) => v?.productId && /^[a-z0-9-]+$/i.test(k),
  );
  if (!filas.length) filas.push(["base", null]);
  return filas.map(([k, v]) => {
    const acabado =
      {
        normal: "Normal",
        holofoil: "Holofoil",
        "reverse-holofoil": "Reverse Holofoil",
        base: "Sin acabado",
      }[k] || k;
    const precio = v
      ? mercadoTCG(v.productId, acabado, v.marketPrice, t.updated, d?.cambio)
      : null;
    return {
      juego: "Pokémon",
      rareza: c.rarity,
      ref: "pkm:" + c.id + ":" + k,
      codigo: c.id,
      titulo: c.name,
      coleccion: c.set.name,
      firma: c.illustrator || "",
      version: acabado,
      normal: k === "normal" || k === "base",
      foto: c.image?.startsWith("https://assets.tcgdex.net/")
        ? c.image + "/high.webp"
        : "",
      enlace:
        "https://www.pokemon.com/us/pokemon-tcg/pokemon-cards/series/" +
        c.set.id +
        "/" +
        c.localId +
        "/",
      precio,
    };
  });
}
export async function resolverFicha({ juego, id }) {
  const d = await cargarPrecios();
  if (juego === "tcg" && d) {
    const refs = Object.keys(d.swu).filter((ref) => d.swu[ref][0] === id);
    if (refs.length) {
      const idx = await cargarSWU();
      return refs.map((ref) => idx?.porId.get(ref)).filter(Boolean);
    }
    const codigo = Object.keys(d.op).find((k) =>
      d.op[k].some((x) => x[0] === id),
    );
    if (codigo)
      return opcionesOP(d, codigo, await cargarArtistas()).filter(
        (f) => f.ref.split(":")[1] === String(id),
      );
    return opcionesMagic("tcgplayer/" + id, d);
  }
  if (juego === "op" && d) return opcionesOP(d, id, await cargarArtistas());
  if (juego === "mtg") return opcionesMagic(id, d);
  if (juego === "pkm") return opcionesPokemon(id, d);
  return [];
}
export async function desdeReferencia(ref, todas = false) {
  const [juego, id, ...resto] = ref.split(":");
  let filas = [];
  if (juego === "op" && /^\d+$/.test(id)) {
    const d = await cargarPrecios();
    const code =
      d &&
      Object.keys(d.op).find((k) => d.op[k].some((x) => x[0] === Number(id)));
    if (code) filas = opcionesOP(d, code, await cargarArtistas());
  } else if (
    juego === "mtg" &&
    mtg.test([id, ...resto.slice(0, 2)].join("/"))
  ) {
    filas = await resolverFicha({
      juego,
      id: [id, ...resto.slice(0, 2)].join("/"),
    });
  } else if (juego === "pkm" && codigoPokemon.test(id))
    filas = await resolverFicha({ juego, id });
  return todas ? filas : filas.find((f) => f.ref === ref);
}
const formato = (n, c) =>
  new Intl.NumberFormat("es-ES", { style: "currency", currency: c }).format(n);
export function resumen(precio) {
  if (!precio) return null;
  const { usd, eur, cambio, fecha, fuente, acabado } = precio;
  const reciente = Date.now() - Date.parse(fecha) < 72 * 3600000;
  let valor = "Sin precio";
  if (!reciente) valor = "Consultar precio";
  else if (eur) valor = formato(eur, "EUR");
  else if (usd) valor = formato(usd, "USD");
  const convertir =
    reciente &&
    !eur &&
    usd &&
    cambio?.[1] > 0 &&
    Date.now() - Date.parse(cambio[0]) < 8 * 86400000;
  const fechaES = (s) =>
    new Date(s).toLocaleDateString("es-ES", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
    });
  return {
    valor,
    importe: reciente
      ? importe(eur) || (convertir ? importe(usd / cambio[1]) : importe(usd))
      : null,
    moneda: eur || convertir ? "EUR" : "USD",
    euros: convertir ? "≈ " + formato(usd / cambio[1], "EUR") : "",
    detalle: [
      fuente,
      acabado === "Normal" ? "Sin foil" : acabado,
      (precio.consulta ? "Consulta " : "Guía ") +
        (fecha ? fechaES(fecha) : "sin fecha"),
      convertir ? "BCE " + fechaES(cambio[0]) : "",
    ]
      .filter(Boolean)
      .join(" · "),
  };
}

// Sumar cada ejemplar al precio de su impresión, sin prima de firma.
// Si falta el cambio, conservar los dólares como subtotal independiente.
export function valorColeccion() {
  const centimos = new Map();
  let valoradas = 0,
    revisadas = 0;
  return (pieza, ficha, precio) => {
    revisadas++;
    const dato = resumen(precio);
    if (
      dato?.importe &&
      ficha &&
      ficha.normal === (pieza.variante !== "especial")
    ) {
      valoradas++;
      const moneda = dato.moneda;
      centimos.set(
        moneda,
        (centimos.get(moneda) || 0) + Math.round(dato.importe * 100),
      );
    }
    const total = ["EUR", "USD"]
      .filter((m) => centimos.has(m))
      .map((m) => formato(centimos.get(m) / 100, m))
      .join(" + ");
    return { total, valoradas, revisadas };
  };
}
