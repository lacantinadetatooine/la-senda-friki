import { normal } from "./coincidencias.mjs";

let descarga;
export function cargarCartas() {
  // Descargar una vez y solo al analizar cartas. Un fallo de red permite reintentar.
  return (descarga ??= fetch(new URL("./cartas.json?v=20", import.meta.url))
    .then((r) => {
      if (!r.ok) throw Error();
      return r.json();
    })
    .catch(() => {
      descarga = null;
      return null;
    }));
}

const coincide = (texto, k) => k && texto.includes(" " + k + " ");
const unico = (valores) => (new Set(valores).size === 1 ? valores[0] : "");
const ficha = (titulo, obra, firma = "") => ({
  tipo: "carta",
  titulo,
  obra,
  firma,
  catalogo: true,
});

// Separar cabecera, reglas y pie. Ningún texto del cuerpo se usa como título.
export function reconocerCarta(lineas, filas) {
  if (!filas?.length || !lineas.length) return null;
  const texto = (ls) => " " + normal(ls.map((l) => l.text).join(" ")) + " ";
  const arriba = lineas.filter((l) => l.y < 0.3 && l.confidence >= 45);
  const cabecera = texto(arriba);
  const titulos = new Set(arriba.map((l) => normal(l.text)));
  const sinEspacios = new Set([...titulos].map((t) => t.replaceAll(" ", "")));
  const aislados = new Set(
    arriba
      .filter((l) => l.soloCatalogo && l.confidence >= 85)
      .map((l) => normal(l.text)),
  );
  const pieNombres = new Set(
    lineas
      .filter(
        (l) =>
          l.y > 0.84 &&
          l.y < 0.925 &&
          l.confidence >= (l.soloCatalogo ? 48 : 60),
      )
      .map((l) => normal(l.text)),
  );
  const pie = lineas
    .filter((l) => l.y > 0.74)
    .map((l) => l.text)
    .join(" ")
    .toUpperCase();
  const op = pie.match(
    /\b((?:OP|ST|EB|PRB)[0-9O]{2}|P)\s*[-–— ]\s*([0-9O]{3})\b/,
  );
  if (op) {
    const id = op[1].replace(/O(?!P)/g, "0") + "-" + op[2].replace(/O/g, "0");
    const r = filas.find(([set, n]) => set === "OP" && n === id);
    if (r) return ficha(r[2], "One Piece");
  }
  const sw = pie.match(
    /\b([A-Z]{3}|IC27)\b[\s\W_]*(?:EN|ES|FR|DE|IT)\b[^0-9]{0,8}(\d{3,4})\b/,
  );
  const fraccion = pie.match(/\b0*(\d{1,3})\s*\/\s*(\d{2,3})\b/);
  const cuerpo = texto(
    lineas.filter((l) => l.y >= 0.3 && l.y < 0.88 && l.confidence >= 48),
  );
  const credito = normal(pie);
  const pokemon =
    /\b(?:pokemon|basic|basico|stage|hp|ps|weakness|debilidad|retreat)\b/.test(
      cabecera + cuerpo + credito,
    );
  const marcasSW = /\b(?:star wars|jedi|lfl)\b/.test(cabecera + credito);
  const marcasOP =
    /\b(?:character|leader|one piece|straw hat|pirates|characters|don|your opponent)\b/.test(
      cuerpo + " " + credito,
    );
  const marcasUnidad =
    /\b(unit|event|space|ground|leader|unidad|terrestre|star wars|jedi)\b/.test(
      cabecera,
    );
  // El símbolo V se confunde a menudo con una Y. Exigir tanto el distintivo
  // de la cabecera como la regla del pie y una segunda lectura del nombre.
  const reglaV =
    pokemon &&
    /\b[vy] rule\b/.test(credito) &&
    arriba.some((l) => / [vy]$/.test(normal(l.text)));
  const candidatos = [];
  for (const [set, num, nombre, autor, claves, hp] of filas) {
    if (set === "OP") {
      if (
        marcasOP &&
        !pokemon &&
        nombre.length >= 5 &&
        pieNombres.has(normal(nombre))
      )
        return ficha(nombre, "One Piece");
      continue;
    }
    const pk = set[0] === "/";
    const numero = pk
      ? fraccion && set === "/" + fraccion[2] && +num === +fraccion[1]
      : sw && set === sw[1] && num === sw[2];
    const titulo = normal(nombre);
    const conV =
      pk &&
      reglaV &&
      titulo.endsWith(" v") &&
      coincide(cabecera, titulo.slice(0, -2));
    const nombreLeido =
      titulo.length >= 4 &&
      (conV ||
        titulos.has(titulo) ||
        (pk && coincide(cabecera, titulo)) ||
        (!pk &&
          titulo.length >= 8 &&
          sinEspacios.has(titulo.replaceAll(" ", ""))));
    const pistas = claves
      .split("|")
      .map(normal)
      .filter(
        (k) => k.length >= 7 && (pk ? coincide(cuerpo, k) : titulos.has(k)),
      );
    if (!numero && !pistas.length && !nombreLeido) continue;
    const artista =
      autor && normal(autor).length >= 6 && credito.includes(normal(autor));
    const salud = pk && hp && coincide(cabecera, hp);
    if (pk && marcasSW) continue;
    const subtituloLargo =
      !pk && pistas.some((k) => k.length >= 13 && k.split(" ").length >= 3);
    const contexto = pk
      ? pokemon || salud || (titulo.length >= 6 && aislados.has(titulo))
      : marcasUnidad || subtituloLargo;
    if (
      !contexto &&
      !artista &&
      !(numero && !pk) &&
      pistas.length < 2 &&
      !(pistas.length && nombreLeido)
    )
      continue;
    // Un código de otra franquicia con la misma fracción no identifica un Pokémon.
    if (pk && !pokemon && !salud && !nombreLeido && !pistas.length && !artista)
      continue;
    const peso =
      (numero ? 12 : 0) +
      pistas.length * 6 +
      (nombreLeido ? 7 : 0) +
      (conV ? 2 : 0) +
      (artista ? 5 : 0) +
      (salud ? 2 : 0);
    candidatos.push({
      nombre,
      autor,
      pk,
      peso,
      conAutor: !!(numero || pistas.length || artista),
    });
  }
  if (!candidatos.length) return null;
  const max = Math.max(...candidatos.map((c) => c.peso));
  const mejores = candidatos.filter((c) => c.peso === max);
  const titulo = unico(mejores.map((c) => c.nombre));
  if (!titulo || mejores.some((c) => c.pk !== mejores[0].pk)) return null;
  const autor = unico(mejores.map((c) => (c.conAutor ? c.autor : "")));
  return ficha(titulo, mejores[0].pk ? "Pokémon" : "Star Wars", autor);
}
