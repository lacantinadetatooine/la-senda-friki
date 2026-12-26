import { normal } from "./coincidencias.mjs";

const juego = "Magic: The Gathering";
const clave = (t) => normal(t).replaceAll(" ", "").replaceAll("0", "o");
const unico = (lista) => (new Set(lista).size === 1 ? lista[0] : "");
const numero = (n) => n.replace(/^0+(?=\d)/, "").toLowerCase();
let promesa;
export function cargarMagic() {
  return (promesa ??= fetch(new URL("./magic.json?v=23", import.meta.url), {
    signal: AbortSignal.timeout(10500),
  })
    .then((r) => {
      if (!r.ok) throw Error();
      return r.json();
    })
    .then(indiceMagic)
    .catch(() => {
      promesa = null;
      return null;
    }));
}

// Un mismo nombre traducido se puede repetir en varias impresiones.
export function indiceMagic({ sets, cartas }) {
  const nombres = new Map(),
    codigos = new Map();
  function agregar(m, k, v) {
    if (!m.has(k)) m.set(k, []);
    m.get(k).push(v);
  }
  for (const [en, filas] of cartas) {
    for (const [es, set, n, autor] of filas) {
      const f = { en, es, set, n: numero(n), autor };
      agregar(nombres, clave(en), f);
      if (es && clave(es) !== clave(en)) agregar(nombres, clave(es), f);
      agregar(codigos, set + " " + f.n, f);
    }
  }
  return { sets, nombres, codigos };
}
function opcion(f, sets, es) {
  return {
    tipo: "carta",
    catalogo: true,
    obra: juego,
    titulo: (es && f.es) || f.en,
    firma: f.autor,
    coleccion: sets[f.set],
    codigo: f.set + " " + f.n.toUpperCase(),
  };
}
export function buscarMagic(texto, indice) {
  if (!indice) return [];
  const m = texto
    .trim()
    .toUpperCase()
    .match(/^([A-Z0-9]{2,6})[- ]+(\d+[A-Z]?)$/);
  const q = clave(texto);
  const filas = m
    ? indice.codigos.get(m[1] + " " + numero(m[2]))
    : indice.nombres.get(q);
  return (filas || [])
    .slice(0, 12)
    .map((f) => opcion(f, indice.sets, m || clave(f.es) === q));
}
export function reconocerMagic(lineas, indice, manual = false) {
  if (!indice) return null;
  const { nombres, codigos, sets } = indice;
  const pie = lineas.filter(
    (l) => l.y > 0.83 && !l.lateral && l.confidence >= 35,
  );
  const letras = clave(pie.map((l) => l.text).join(" "));
  const colecciones = new Set(),
    numeros = new Set();
  let esp = false;
  for (const l of pie) {
    const texto = normal(l.text).toUpperCase();
    const set = texto.match(/\b([A-Z0-9]{2,6}) (EN|SP|ES|FR|DE|IT|JP|PT)\b/);
    if (set && Object.hasOwn(sets, set[1])) {
      colecciones.add(set[1]);
      if (["SP", "ES"].includes(set[2])) esp = true;
    }
    const n =
      texto.match(/\b[CURMSPL] (\d{3,5}[A-Z]?)\b/) ||
      (l.zonaMagic === "numero" && texto.match(/^(\d{4}[A-Z]?)$/));
    if (n && l.confidence >= 55) numeros.add(numero(n[1]));
  }
  const set = unico([...colecciones]),
    num = unico([...numeros]);
  const senal =
    !!set ||
    /\b(?:wizards of the coast|criatura|conjuro|legendary|instantaneo|sorcery|planeswalker|enchantment|equipar|hechizo|magic the gathering|creature|encantamiento)\b/.test(
      normal(lineas.map((l) => l.text).join(" ")),
    );
  const titulos = lineas
    .filter(
      (l) =>
        l.y < 0.24 &&
        !l.lateral &&
        l.confidence >= 45 &&
        (!l.soloCatalogo || l.zonaMagic === "titulo"),
    )
    .map((l) => clave(l.text))
    .filter((k) => k.length >= (manual || senal ? 3 : 12) && nombres.has(k))
    .sort((a, b) => b.length - a.length);
  const q = titulos[0];
  const firmaImpresa = (f) =>
    f.autor && clave(f.autor).length >= 6 && letras.includes(clave(f.autor));
  let grupo = nombres.get(q) || [];
  if (!grupo.length) {
    // Recuperar un título ilegible solo si coinciden referencia y crédito.
    if (!set || !num) return null;
    grupo = (codigos.get(set + " " + num) || []).filter(firmaImpresa);
    if (grupo.length !== 1) return null;
  } else {
    if (
      !manual &&
      !senal &&
      !grupo.some(firmaImpresa) &&
      !lineas.some((l) => clave(l.text) === q && l.confidence >= 80)
    )
      return null;
    const filtrado = grupo.filter(
      (f) => (!set || f.set === set) && (!num || f.n === num),
    );
    if (set && !filtrado.length) return null;
    if (filtrado.length && (set || num)) grupo = filtrado;
    const conFirma = grupo.filter(firmaImpresa);
    if (conFirma.length) grupo = conFirma;
  }
  const opciones = grupo.map((f) =>
    opcion(f, sets, q ? clave(f.es) === q : esp),
  );
  const titulo = unico(opciones.map((f) => f.titulo));
  if (!titulo) return null;
  const coleccion = unico(opciones.map((f) => f.coleccion));
  const firma = unico(opciones.map((f) => f.firma));
  return {
    tipo: "carta",
    catalogo: true,
    titulo,
    obra: juego,
    coleccion,
    firma,
    opciones:
      (!coleccion || !firma) && opciones.length > 1
        ? opciones.slice(0, 12)
        : [],
  };
}

export function porIlustracionMagic(ref, indice) {
  if (!ref.startsWith("MTG-")) return null;
  const opciones = buscarMagic(ref.slice(4), indice);
  return opciones.length === 1 ? { ...opciones[0], ilustracion: true } : null;
}
