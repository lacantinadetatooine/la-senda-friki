import { normal } from "./coincidencias.mjs";

const cdn = "https://cdn.svc.asmodee.net/production-payload-swu/card_medias/";
const web = "https://www.starwarsunlimited.com";
const variantes = {
  standard: "Normal",
  hyperspace: "Hyperspace",
  showcase: "Showcase",
  "standard-foil": "Normal foil",
  "hyperspace-foil": "Hyperspace Foil",
  "weekly-play": "Juego semanal",
};
const clave = (t) => normal(t).replaceAll(" ", "");
const id = /^[a-f0-9]{24}$/;
let pendiente;
export function cargarSWU() {
  return (pendiente ??= fetch(new URL("./swu.json?v=23", import.meta.url), {
    signal: AbortSignal.timeout(15000),
  })
    .then((r) => {
      if (!r.ok) throw Error();
      return r.json();
    })
    .then(indiceSWU)
    .catch(() => {
      pendiente = null;
      return null;
    }));
}
export function indiceSWU({ sets, cartas }) {
  const porId = new Map(),
    porCarta = new Map(),
    porNombre = new Map(),
    porSub = new Map(),
    porCodigo = new Map();
  function agregar(m, k, f) {
    if (!k) return;
    if (!m.has(k)) m.set(k, []);
    m.get(k).push(f);
  }
  for (const [grupo, ref, set, n, titulo, sub, v, firma, archivo] of cartas) {
    if (!id.test(ref) || !id.test(grupo)) continue;
    const foto =
      archivo &&
      !/[\\/]/.test(archivo) &&
      /\.(?:png|webp|jpe?g)$/i.test(archivo)
        ? cdn + encodeURIComponent(archivo)
        : "";
    const f = {
      grupo,
      ref,
      set,
      codigo: set + " " + n,
      titulo,
      sub,
      firma,
      foto,
      // El cuarto carácter del bloque de tipo identifica las bases del catálogo.
      base: !!foto && /^[^_]+_[^_]+_[A-Z]{3}B[A-Z]_/.test(archivo),
      coleccion: sets[set],
      version: variantes[v] || v.replaceAll("-", " ") || "Otra edición",
      normal: v === "standard",
      enlace: web + "/es/card/" + grupo + "?printing=" + ref + "&locale=es",
    };
    porId.set(ref, f);
    agregar(porCarta, grupo, f);
    agregar(porNombre, clave(titulo), f);
    agregar(porSub, clave(sub), f);
    agregar(porCodigo, clave(f.codigo), f);
  }
  return { porId, porCarta, porNombre, porSub, porCodigo };
}
// No se visita el enlace pegado. Solo se aceptan los identificadores oficiales
// y se verifica que la impresión pertenece a la ficha.
export function leerEnlace(texto) {
  try {
    const u = new URL(texto.trim());
    if (
      u.protocol !== "https:" ||
      !["www.starwarsunlimited.com", "starwarsunlimited.com"].includes(
        u.hostname,
      ) ||
      u.port ||
      u.username ||
      u.password
    )
      return null;
    const grupo = u.pathname.match(
      /^\/(?:(?:es|en|de|it|fr)\/)?card\/([a-f0-9]{24})\/?$/,
    )?.[1];
    const refs = u.searchParams.getAll("printing");
    if (!grupo || refs.length > 1 || (refs.length && !id.test(refs[0])))
      return null;
    return { grupo, ref: refs[0] || "" };
  } catch {
    return null;
  }
}
export function resolverEnlace(url, idx) {
  const link = leerEnlace(url);
  if (!link || !idx) return [];
  if (!link.ref) return idx.porCarta.get(link.grupo) || [];
  const ficha = idx.porId.get(link.ref);
  return ficha?.grupo === link.grupo ? [ficha] : [];
}
export function versionesSWU(f, idx) {
  if (!idx) return [];
  if (f.grupo) return idx.porCarta.get(f.grupo) || [];
  const q = clave(f.titulo);
  const filas =
    idx.porCodigo.get(q) || idx.porNombre.get(q) || idx.porSub.get(q) || [];
  const sub = f.sub ? filas.filter((c) => clave(c.sub) === clave(f.sub)) : [];
  const grupo = sub.length ? sub : filas;
  // Una coincidencia de dibujo puede corresponder a varios marcos.
  const ids = new Set(
    grupo
      .filter((c) => f.firma && clave(c.firma) === clave(f.firma))
      .map((c) => c.grupo),
  );
  const opciones =
    ids.size === 1 ? grupo.filter((c) => ids.has(c.grupo)) : grupo;
  return opciones
    .slice()
    .sort(
      (a, b) =>
        Number(b.normal) - Number(a.normal) || a.codigo.localeCompare(b.codigo),
    );
}
