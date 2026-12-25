import { normal } from "./coincidencias.mjs";

const series = [
  "Star Wars",
  "Star Trek",
  "Harry Potter",
  "El Señor de los Anillos",
  "The Lord of the Rings",
  "One Piece",
  "Pokémon",
  "Dragon Ball",
  "Yu-Gi-Oh!",
  "Magic: The Gathering",
  "Disney Lorcana",
  "Naruto",
  "Spider-Man",
  "Batman",
  "Marvel",
  "DC Comics",
  "Stranger Things",
  "The Mandalorian",
  "Demon Slayer",
  "Attack on Titan",
  "Digimon",
];
const credito =
  /^(?:[il]lustraci[oó]n|[il]lustradora?|[il]llustrat(?:or|ion)|[il]ll?us\.?|art(?:work)?(?: by)?|arte|artista|autor[a]?|artist|dibujo|dibujante|gui[oó]n|portada)(?:\s+(?:de|por))?[\s:·-]+(.+)$/iu;
const marca = /^(?:saga|serie|colecci[oó]n|obra|franquicia)[\s:·-]+(.+)$/iu;
const nombre = /^(?:t[ií]tulo|nombre|personaje|name|title)\s*[:·-]\s*(.+)$/iu;
const limpia = (s) =>
  s
    .replace(/\s+/gu, " ")
    .replace(/^[\s|:•·]+|[\s|•·]+$/gu, "")
    .trim()
    .slice(0, 100);
const contiene = (s, valor) =>
  (" " + s + " ").includes(" " + normal(valor) + " ");

export function extraer(lineas, perfiles = []) {
  const utiles = lineas
    .filter((l) => l.confidence >= 55)
    .map((l) => ({ ...l, text: limpia(l.text.split("©")[0]) }))
    .filter(
      (l) =>
        l.text &&
        !/https?:|www\.|@|©|copyright|all rights|reservados/i.test(l.text),
    );
  const texto = normal(utiles.map((l) => l.text).join(" "));
  const tipo = /\b(funko|vinyl figure|pop vinyl|vinyl bobble head)\b/.test(
    texto,
  )
    ? "funko"
    : /\b(carta|card|trading card game|tcg|basic|basico|trainer|entrenador|creature|pokemon|illus|instantaneo|hechizo|energia|hp|ps)\b/.test(
          texto,
        ) ||
        /\b\d{1,4}\s*\/\s*\d{2,4}\b/.test(utiles.map((l) => l.text).join(" "))
      ? "carta"
      : /\b(comic|comics|isbn|guion|portada|grapa|manga)\b/.test(texto)
        ? "comic"
        : "";
  const etiquetas = (re) =>
    utiles.map((l) => l.text.match(re)?.[1]).filter(Boolean);
  const obras = [
    ...new Set([
      ...perfiles.flatMap((p) => [...p.sagas, ...p.obras]),
      ...series,
    ]),
  ]
    .filter((s) => normal(s).length >= 4)
    .sort((a, b) => b.length - a.length);
  const obra =
    etiquetas(marca)[0] ||
    obras.find((s) => utiles.some((l) => contiene(normal(l.text), s))) ||
    obras.find((s) => contiene(texto, s)) ||
    "";
  const artistas = [
    ...new Set(
      etiquetas(credito)
        .map((s) => s.split(/[©|•]/)[0].trim())
        .filter(
          (s) =>
            /^[\p{L}][\p{L} .’'\-]{1,55}$/u.test(s) && s.split(" ").length <= 5,
        ),
    ),
  ];
  const firma = artistas.length === 1 ? artistas[0] : "";
  const opciones = utiles
    .filter(
      (l) =>
        !credito.test(l.text) && !marca.test(l.text) && !nombre.test(l.text),
    )
    .map((l) => ({
      ...l,
      text: limpia(
        l.text
          .replace(/^(?:basic|básico|fase \d|stage \d)\s+/i, "")
          .replace(/\s+(?:(?:HP|PS)\s*\d+|\d+\s*(?:HP|PS))\b.*$/i, ""),
      ),
    }))
    .filter(
      (l) =>
        l.text.length <= 75 &&
        /\p{L}{2}/u.test(l.text) &&
        l.text.split(" ").length <= 9 &&
        !/^(?:vinyl|funko|pop\b|trading card|carta\b|comic$|básico$|basic$|hp\b|ps\b|weakness|debilidad|resistencia|retirada|warning|advertencia|isbn|www\b|edición|made in|the pokémon company|illustrated by)/iu.test(
          l.text,
        ),
    );
  // Destaca el nombre de la pieza frente al logotipo y al texto de reglas.
  const altura = Math.max(1, ...opciones.map((l) => l.alto));
  const peso = (l) =>
    (l.alto / altura) * 45 +
    l.confidence / 4 +
    (tipo === "funko" ? l.y : 1 - l.y) * 30 -
    (obras.some((s) => normal(s) === normal(l.text)) ? 35 : 0);
  opciones.sort((a, b) => peso(b) - peso(a));
  const titulo = etiquetas(nombre)[0] || opciones[0]?.text || obra;
  return {
    tipo,
    titulo: limpia(titulo),
    obra: limpia(obra),
    firma: limpia(firma),
  };
}

// El motor y los idiomas se descargan del propio sitio al elegir una foto.
export async function leer(imagen, signal, progreso) {
  const { default: T } = await import("./vendor/ocr/tesseract.esm.min.js");
  signal.throwIfAborted();
  const base = new URL("./vendor/ocr/", import.meta.url).href;
  const worker = await T.createWorker("spa+eng", 1, {
    workerPath: base + "worker.min.js",
    workerBlobURL: false,
    corePath: base,
    langPath: base,
    errorHandler: () => {},
    logger: (m) => {
      if (!signal.aborted && m.status === "recognizing text")
        progreso(Math.round(m.progress * 100));
    },
  });
  const parar = () => worker.terminate();
  signal.addEventListener("abort", parar, { once: true });
  try {
    signal.throwIfAborted();
    await worker.setParameters({
      tessedit_pageseg_mode: T.PSM.SPARSE_TEXT,
      user_defined_dpi: "240",
    });
    const { data } = await worker.recognize(
      imagen,
      {},
      { blocks: true, text: false },
    );
    return (data.blocks || []).flatMap((b) =>
      b.paragraphs.flatMap((p) =>
        p.lines.map((l) => ({
          text: l.text,
          confidence: l.confidence,
          alto: l.bbox.y1 - l.bbox.y0,
          y: l.bbox.y0 / imagen.height,
        })),
      ),
    );
  } finally {
    signal.removeEventListener("abort", parar);
    await worker.terminate();
  }
}
