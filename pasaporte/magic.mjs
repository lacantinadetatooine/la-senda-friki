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
export function buscarMagic(texto, indice, pista = "") {
  if (!indice) return [];
  const entrada = normal(texto).toUpperCase();
  // La letra que precede a las cuatro cifras indica la rareza, no el set.
  const pie = entrada.match(
    /^(?:([A-Z0-9]{2,6}) )?[CURMSPL] ?(\d{4,5}[A-Z]?)(?: ([A-Z0-9]{2,6}))?$/,
  );
  if (pie) {
    const set = pie[1] || pie[3],
      n = numero(pie[2]);
    if (set)
      return (indice.codigos.get(set + " " + n) || []).map((f) =>
        opcion(f, indice.sets, true),
      );
    // Un número suelto se repite en muchas expansiones. La lectura parcial
    // solo ordena las sugerencias, la persona siempre elige una edición.
    const lectura = clave(pista);
    const partes = normal(pista)
      .split(" ")
      .filter((t) => t.length >= 3);
    const preferencia = (f) => {
      const t = [clave(f.en), clave(f.es)];
      return (
        (lectura && t.includes(lectura) ? 100 : 0) +
        partes.filter((s) => t.some((k) => k.includes(s))).length * 5 +
        (lectura && t.some((k) => k.startsWith(lectura[0])) ? 1 : 0)
      );
    };
    return [...indice.codigos.entries()]
      .filter(([k]) => k.endsWith(" " + n))
      .flatMap(([, fichas]) => fichas)
      .sort((a, b) => preferencia(b) - preferencia(a))
      .map((f) => opcion(f, indice.sets, true));
  }
  const m = entrada.match(/^([A-Z0-9]{2,6}) (\d+[A-Z]?)$/);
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
      texto.match(/\b[CURMSPL] ?(\d{3,5}[A-Z]?)\b/) ||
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
  const cabecera = lineas.filter(
    (l) =>
      l.y < 0.24 && !l.lateral && (!l.soloCatalogo || l.zonaMagic === "titulo"),
  );
  const titulos = cabecera
    .filter(
      (l) =>
        l.confidence >= 45 &&
        clave(l.text).length >=
          (manual || senal ? 3 : l.confidence >= 85 ? 8 : 12),
    )
    .map((l) => clave(l.text))
    .filter((k) => nombres.has(k))
    .sort((a, b) => b.length - a.length);
  const q = titulos[0];
  const firmaImpresa = (f) =>
    f.autor && clave(f.autor).length >= 6 && letras.includes(clave(f.autor));
  let grupo = nombres.get(q) || [];
  if (!grupo.length) {
    // Exigir la edición y el número más una segunda pista independiente.
    if (!set || !num) return null;
    const fragmentos = cabecera
      .filter((l) => l.confidence >= 35)
      .map((l) =>
        normal(l.text)
          .replace(/[\d ]+$/, "")
          .split(" "),
      );
    const compatible = (nombre) => {
      const k = clave(nombre);
      return fragmentos.some((partes) => {
        const inicio = partes[0],
          fin = partes.at(-1);
        return (
          (inicio.length >= 5 && k.startsWith(inicio)) ||
          (fin.length >= 5 && k.endsWith(fin)) ||
          (partes.length > 1 &&
            inicio &&
            fin.length >= 3 &&
            k.startsWith(inicio) &&
            k.endsWith(fin))
        );
      });
    };
    grupo = (codigos.get(set + " " + num) || []).filter(
      (f) => firmaImpresa(f) || compatible(f.en) || compatible(f.es),
    );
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
    codigo: unico(opciones.map((f) => f.codigo)),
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
