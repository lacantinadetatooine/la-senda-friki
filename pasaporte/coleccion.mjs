import { normal } from "./coincidencias.mjs";

import { tipoVisible } from "./biblioteca.mjs?v=42";

const comparar = new Intl.Collator("es", { numeric: true, sensitivity: "base" })
  .compare;
export function juego(p) {
  if (tipoVisible(p) === "libro") return "Libros";
  if (p.tipo !== "carta") return p.tipo === "comic" ? "Cómics" : "Funkos";
  const obra = p.obra?.split("·")[0].trim() || "";
  const clave = normal(obra);
  if (p.swu || /^(star wars|swu|sw unlimited|sw)\b/.test(clave))
    return "Star Wars Unlimited";
  if (p.mercado?.startsWith("mtg:") || /^(magic|mtg)\b/.test(clave))
    return "Magic";
  if (
    p.mercado?.startsWith("op:") ||
    /^(one piece|onepiece|optcg)\b/.test(clave)
  )
    return "One Piece";
  if (p.mercado?.startsWith("pkm:") || /^pokemon\b/.test(clave))
    return "Pokémon";
  return obra || "Cartas sin colección";
}

const rarezas = [
  ["Común", "c", "common", "comun"],
  ["Poco común", "uc", "uncommon", "poco comun", "infrecuente"],
  ["Rara", "r", "rare", "rara"],
  ["Rara holo", "rare holo", "holo rare", "rara holo"],
  ["Superrara", "sr", "super rare", "superrara"],
  ["Ultrarrara", "ultra rare", "rare ultra", "ultrarrara"],
  ["Mítica", "mythic", "mythic rare", "mitica"],
  ["Legendaria", "legendary", "legendaria"],
  ["Secreta", "sec", "secret rare", "secreta"],
  ["Especial", "special", "especial"],
  ["Tesoro", "tr", "treasure rare", "tesoro"],
  ["Líder", "l", "leader", "lider"],
  ["Promo", "pr", "promo"],
];
export function rareza(texto) {
  if (!texto || texto === "None") return "";
  return rarezas.find((f) => f.includes(normal(texto)))?.[0] || texto;
}
function rango(p) {
  if (!p.rareza) return -1;
  const i = rarezas.findIndex((f) => f[0] === rareza(p.rareza));
  return i < 0 ? 0 : i;
}
export function varianteCarta(p) {
  if (p.tipo !== "carta") return "";
  return p.variante === "especial" ? "especial" : "normal";
}
export const rolesFirma = {
  ilustrador: "Ilustrador/a",
  actor: "Actor o actriz",
  doblaje: "Actor o actriz de doblaje",
  autor: "Autor/a",
  otro: "Otra persona",
};
export function autor(p) {
  const credito = p.autor?.trim();
  if (credito) return credito;
  if (p.rolFirma === "ilustrador") return p.firma?.trim() || "";
  if (p.rolExtra === "ilustrador") return p.firmaExtra?.trim() || "";
  // Compatibilidad con el lector antiguo, que solo guardaba la firma.
  return !p.rolFirma && p.autor == null ? p.firma?.trim() || "" : "";
}
export function tieneFirma(p) {
  return !!(p.firmada || p.firmaExtra);
}
export function detallesFirma(p) {
  const lineas = [];
  const credito = p.autor?.trim();
  const mismoNombre = credito && normal(credito) === normal(p.firma);
  const pendienteIlustrador =
    !p.firmada && mismoNombre && (!p.rolFirma || p.rolFirma === "ilustrador");
  if (
    credito &&
    !(p.firmada && mismoNombre) &&
    !(p.rolExtra === "ilustrador" && normal(p.firmaExtra) === normal(credito))
  )
    lineas.push("Ilustración · " + credito);
  function agregar(nombre, rol, obtenida) {
    if (!nombre && !rol) return;
    const quien = [rolesFirma[rol], nombre].filter(Boolean).join(" · ");
    lineas.push((obtenida ? "Firma" : "Pendiente") + " · " + quien);
  }
  if (!pendienteIlustrador || p.firmaExtra)
    agregar(p.firma, p.rolFirma, p.firmada);
  if (p.firmaExtra) agregar(p.firmaExtra, p.rolExtra, true);
  return lineas;
}
export function agrupar(filas, clave) {
  const grupos = new Map();
  for (const p of filas) {
    const k = clave(p);
    if (!grupos.has(k)) grupos.set(k, []);
    grupos.get(k).push(p);
  }
  return grupos;
}
// La lista llega por fecha de alta descendente. Cambiar el orden dentro de
// un juego nunca cambia la posición del grupo respecto a los demás juegos.
export function secciones(
  filas,
  { tipo, estado, coleccion, variante, artista, orden },
) {
  const titulo = (a, b) => comparar(a.titulo, b.titulo);
  const ordenar = {
    az: titulo,
    za: (a, b) => titulo(b, a),
    rareza: (a, b) =>
      rango(b) - rango(a) ||
      comparar(rareza(a.rareza), rareza(b.rareza)) ||
      titulo(a, b),
    autor: (a, b) => comparar(autor(a) || "￿", autor(b) || "￿") || titulo(a, b),
  };
  const grupos = agrupar(filas, juego),
    resultado = [];
  for (const [nombre, grupo] of grupos) {
    const visibles = grupo.filter(
      (p) =>
        (!tipo || tipoVisible(p) === tipo) &&
        (!estado || (estado === "firmada" ? tieneFirma(p) : !p.firmada)) &&
        (!coleccion || (p.tipo === "carta" && nombre === coleccion)) &&
        (!variante || varianteCarta(p) === variante) &&
        (!artista || normal(autor(p)) === artista),
    );
    if (!visibles.length) continue;
    if (orden === "antiguas") visibles.reverse();
    else if (ordenar[orden]) visibles.sort(ordenar[orden]);
    resultado.push([nombre, visibles]);
  }
  return resultado;
}
export function duplicada(p, lista) {
  return lista.some((q) => (p.id == null || q.id !== p.id) && mismaCarta(p, q));
}
const compactar = (s) => normal(s).replaceAll(" ", "");
function expansion(p) {
  // El mercado incluye el prefijo del set, el lector suele dar solo su nombre.
  const nombre = p.obra?.split("·").slice(1).join("·") || "";
  return compactar(nombre.replace(/^\s*(?:OP|ST|EB|PRB)-?\d{2}\s*:\s*/i, ""));
}
export function mismaCarta(p, q) {
  if (p.tipo !== "carta" || q.tipo !== "carta") return false;
  const ref = p.swu || p.mercado;
  const otra = q.swu || q.mercado;
  if (ref && otra) return ref === otra;
  if (!normal(p.titulo) || /sin identificar|^pieza\s*·/i.test(p.titulo))
    return false;
  const a = expansion(p),
    b = expansion(q);
  const x = juego(p),
    y = juego(q);
  return (
    compactar(q.titulo) === compactar(p.titulo) &&
    (normal(x) === normal(y) || [x, y].includes("Cartas sin colección")) &&
    varianteCarta(p) === varianteCarta(q) &&
    (!a || !b || a === b)
  );
}

// Nombres para anotar firmas pasadas. No se atribuyen fechas ni invitados de 2027.
export const anteriores = [
  "San Diego Comic-Con Málaga 2026",
  "Japan Weekend Madrid (Febrero 2026)",
  "Mangafest Mérida 2026",
  "Salón del Cómic de València 2026",
  "CifiMad 2026",
  "Japan Weekend Bilbao (Febrero 2026)",
  "Japan Weekend Barcelona 2026",
  "Feria del Cómic de Madrid 2026",
  "InterOcio 2026",
  "Japan Weekend Alicante 2026",
  "Valencia Card Show 2026",
  "Albanime 2026",
  "FicZone Granada 2026",
  "Comic Barcelona 2026",
  "Japan Weekend Valencia 2026",
  "FreakCon 2026",
  "Euskal Encounter 2026",
  "Japan Weekend Madrid (Septiembre 2026)",
  "Japan Weekend Bilbao (Otoño 2026)",
  "Manga Barcelona 2026",
];
