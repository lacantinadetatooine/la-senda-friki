import { frontalFunko } from "./fichas-funko.mjs";
import { formatos } from "./encuadre.mjs?v=21";
import { normal } from "./coincidencias.mjs";

import subtitulos from "./subtitulos-swu.mjs";
export function porSubtitulo(texto) {
  const k = normal(texto);
  return Object.hasOwn(subtitulos, k) ? subtitulos[k] : null;
}
import nombres from "./nombres-swu.mjs";

// Aceptar una inicial perdida solo cuando el resto del nombre completo
// identifica una única entrada. No deducir nunca el artista por el nombre.
const personajes = new Map();
for (const n of nombres) {
  const clave = normal(n);
  const corta = clave.slice(1).trim();
  if (corta.length >= 7 && corta.includes(" "))
    personajes.set(corta, personajes.has(corta) ? null : n);
}
for (const n of nombres) personajes.set(normal(n), n);
export function personaje(titulo) {
  return personajes.get(normal(titulo));
}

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

export function extraer(lineas, perfiles = [], formato = "") {
  const utiles = lineas
    .filter((l) => !l.soloCatalogo && l.confidence >= 55)
    .map((l) => ({ ...l, text: limpia(l.text.split("©")[0]) }))
    .filter(
      (l) =>
        l.text &&
        !/https?:|www\.|@|©|copyright|all rights|reservados/i.test(l.text),
    );
  const texto = normal(utiles.map((l) => l.text).join(" "));
  const tipo =
    formato ||
    (/\b(funko|vinyl figure|pop vinyl|vinyl bobble head)\b/.test(texto)
      ? "funko"
      : /\b(carta|card|trading card game|tcg|basic|basico|trainer|entrenador|creature|pokemon|illus|instantaneo|hechizo|energia|hp|ps)\b/.test(
            texto,
          ) ||
          /\b\d{1,4}\s*\/\s*\d{2,4}\b/.test(utiles.map((l) => l.text).join(" "))
        ? "carta"
        : /\b(comic|comics|isbn|guion|portada|grapa|manga)\b/.test(texto)
          ? "comic"
          : "");
  if (tipo === "funko") {
    const frontal = frontalFunko(texto);
    if (frontal) return { ...frontal, firma: "" };
  }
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
  if ((tipo === "carta" || !tipo) && (!obra || normal(obra) === "star wars")) {
    const hallados = utiles
      .filter((l) => l.y < 0.3 && l.confidence >= 55)
      .map((l) => porSubtitulo(l.text))
      .filter(Boolean);
    if (hallados.length === 1) {
      const [titulo, artista] = hallados[0];
      const conflicto = utiles.some(
        (l) => l.y < 0.3 && personaje(l.text) && personaje(l.text) !== titulo,
      );
      if (!conflicto)
        return {
          tipo: "carta",
          titulo,
          obra: "Star Wars",
          firma: firma || artista,
        };
    }
  }
  if (tipo === "comic" || !tipo) {
    const palabras = utiles
      .slice()
      .sort((a, b) => a.y - b.y)
      .map((l) => normal(l.text))
      .join(" ")
      .replaceAll(" ", "");
    if (
      (/labromaasesina|thekillingjoke/.test(palabras) &&
        /batman|brianbolland|alanmoore/.test(palabras)) ||
      (/alanmoore/.test(palabras) &&
        /brianbolland/.test(palabras) &&
        /labroma|asesina|killingjoke/.test(palabras))
    )
      return {
        tipo: "comic",
        titulo: "Batman · La broma asesina",
        obra: "Batman",
        firma,
      };
  }
  const opciones = utiles
    .filter(
      (l) =>
        !credito.test(l.text) && !marca.test(l.text) && !nombre.test(l.text),
    )
    .filter((l) => {
      if (tipo === "funko") return l.y >= 0.45;
      if (tipo === "comic") return true;
      return l.y <= (tipo === "carta" ? 0.24 : 0.42);
    })
    .map((l) => ({
      ...l,
      text: limpia(
        l.text
          .replace(/^[^\p{L}\d]+/u, "")
          .replace(/^(?:basic|básico|fase \d|stage \d)\s+/i, "")
          .replace(/\s+(?:(?:HP|PS)\s*\d+|\d+\s*(?:HP|PS))\b.*$/i, ""),
      ),
    }))
    .filter(
      (l) =>
        l.text.length <= 75 &&
        (normal(l.text).replace(/\s/g, "").length >= 4 ||
          /^(?:up|it|h2o|eva|rio)$/i.test(l.text)) &&
        !/^(?:star wars|marvel|dc comics|pokemon|magic the gathering|unidad lider|unidad|espacial|evento|mejora|character|one piece|terrestre|unit|space|ground|leader|event|cover|coming|soon|trainer|entrenador)$/i.test(
          normal(l.text),
        ) &&
        !/^\d+[.)]\s/.test(l.text) &&
        (tipo === "comic" ||
          tipo === "funko" ||
          !/\b(?:vanishing strike|ataque|damage|hechizos?|lanzaste|este turno|this turn|oponente|opponent|discard|descarte|descarta|debilidad|roba una carta|cartas de tu|puntos de dano|resistance|retreat|habilidad|ability|weakness)\b/i.test(
            normal(l.text),
          )) &&
        /\p{L}{2}/u.test(l.text) &&
        l.text.split(" ").length <= 9 &&
        !/^(?:vinyl|bobblehead|bobble head|figurine|figura con|warning|made in|item no|funko|pop\b|trading card|carta\b|comic$|básico$|basic$|hp\b|ps\b|weakness|debilidad|resistencia|retirada|warning|advertencia|isbn|www\b|edición|made in|the pokémon company|illustrated by)/iu.test(
          l.text,
        ),
    );
  // Destaca el nombre de la pieza frente al logotipo y al texto de reglas.
  const altura = Math.max(1, ...opciones.map((l) => l.alto));
  const peso = (l) =>
    (l.alto / altura) * 45 +
    l.confidence / 4 +
    (tipo === "comic"
      ? l.y >= 0.88
        ? -42
        : 0
      : (tipo === "funko" ? l.y : 1 - l.y) * 30) -
    (obras.some((s) => normal(s) === normal(l.text)) ? 35 : 0);
  opciones.sort((a, b) => peso(b) - peso(a));
  let titulo = etiquetas(nombre)[0] || opciones[0]?.text || "";
  // Dos renglones vecinos con letras del mismo tamaño suelen formar el título.
  if (tipo === "comic" && opciones.length > 1 && !etiquetas(nombre).length) {
    const principal = opciones[0];
    const otra = opciones
      .slice(1)
      .find(
        (l) =>
          Math.abs(l.y - principal.y) > 0.012 &&
          Math.abs(l.y - principal.y) < 0.105 &&
          Math.min(l.alto, principal.alto) >=
            0.77 * Math.max(l.alto, principal.alto) &&
          !/[.!?]$/.test(l.text) &&
          l.text.length + principal.text.length < 76,
      );
    if (otra)
      titulo = [principal, otra]
        .sort((a, b) => a.y - b.y)
        .map((l) => l.text)
        .join(" ");
  }
  const candidato =
    (!obra || normal(obra) === "star wars") && personaje(titulo);
  if (candidato && !obra) {
    return { tipo, titulo: candidato, obra: "Star Wars", firma };
  }
  return {
    tipo,
    titulo:
      candidato && normal(candidato) !== normal(titulo)
        ? candidato
        : limpia(titulo),
    obra: limpia(obra),
    firma: limpia(firma),
  };
}

// Una imagen de tienda puede llevar márgenes blancos anchos. Recortar solo
// para el análisis y únicamente si el interior tiene proporciones de carta.
export function sinMargenes(imagen) {
  // drawImage recorta en píxeles de origen, incluso si CSS reduce la foto.
  const ancho = imagen.naturalWidth || imagen.width,
    alto = imagen.naturalHeight || imagen.height;
  const mini = document.createElement("canvas");
  mini.width = 180;
  mini.height = Math.round((180 * alto) / ancho);
  if (mini.height < 112 || mini.height > 380) return imagen;
  const ctx = mini.getContext("2d");
  ctx.drawImage(imagen, 0, 0, mini.width, mini.height);
  const pix = ctx.getImageData(0, 0, mini.width, mini.height).data;
  const xs = new Uint16Array(mini.width),
    ys = new Uint16Array(mini.height);
  for (let i = 0; i < pix.length; i += 4) {
    if (Math.min(pix[i], pix[i + 1], pix[i + 2]) < 228) {
      xs[(i / 4) % mini.width]++;
      ys[Math.floor(i / 4 / mini.width)]++;
    }
  }
  const x = xs.findIndex((n) => n > mini.height * 0.18),
    y = ys.findIndex((n) => n > mini.width * 0.18);
  const w = xs.findLastIndex((n) => n > mini.height * 0.18) - x + 1,
    h = ys.findLastIndex((n) => n > mini.width * 0.18) - y + 1;
  const r = w / h;
  if (
    x < 3 ||
    y < 3 ||
    w < 65 ||
    r < 0.675 ||
    r > 0.76 ||
    Math.abs(2 * x + w - mini.width) > 9 ||
    Math.abs(2 * y + h - mini.height) > 10
  )
    return imagen;
  const salida = document.createElement("canvas");
  const sx = ancho / mini.width,
    sy = alto / mini.height;
  salida.width = Math.round(w * sx);
  salida.height = Math.round(h * sy);
  salida
    .getContext("2d")
    .drawImage(
      imagen,
      x * sx,
      y * sy,
      w * sx,
      h * sy,
      0,
      0,
      salida.width,
      salida.height,
    );
  return salida;
}

// El crédito de One Piece se imprime de abajo arriba. Se lee por separado
// para que no compita con el nombre ni con las reglas.
async function leerLateral(imagen, worker, signal) {
  const c = document.createElement("canvas"),
    ctx = c.getContext("2d");
  c.width = 820;
  c.height = 76;
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.save();
  ctx.translate(800, 13);
  ctx.rotate(Math.PI / 2);
  ctx.drawImage(
    imagen,
    0.968 * imagen.width,
    0.093 * imagen.height,
    0.03 * imagen.width,
    0.34 * imagen.height,
    0,
    0,
    50,
    780,
  );
  ctx.restore();
  const pix = ctx.getImageData(20, 13, 780, 50),
    d = pix.data;
  // Escoger la polaridad del fondo por su luminancia dominante.
  const hist = new Uint32Array(256);
  for (let i = 0; i < d.length; i += 4)
    hist[(d[i] + 2 * d[i + 1] + d[i + 2]) >> 2]++;
  let fondo = 0,
    n = 0;
  while (fondo < 255 && (n += hist[fondo]) < 780 * 25) fondo++;
  for (let i = 0; i < d.length; i += 4) {
    const gris = (d[i] + 2 * d[i + 1] + d[i + 2]) / 4;
    d[i] =
      d[i + 1] =
      d[i + 2] =
        (fondo > 130 ? gris < fondo - 55 : gris > fondo + 70) ? 0 : 255;
  }
  ctx.putImageData(pix, 20, 13);
  signal.throwIfAborted();
  const { data } = await worker.recognize(c);
  return {
    text: data.text.trim(),
    confidence: data.confidence,
    lateral: true,
    y: 0.12,
    soloCatalogo: true,
    alto: 0,
  };
}

// El motor y los idiomas se descargan del propio sitio al elegir una foto.
export async function leer(imagen, signal, progreso, formato = "") {
  const original = imagen;
  if (formato === "pieSW") {
    // Algunas reediciones tienen el mismo dibujo. Ampliar el código de la
    // esquina inferior derecha antes de pedir al usuario que elija.
    imagen = document.createElement("canvas");
    imagen.width = 760;
    imagen.height = 158;
    const ctx = imagen.getContext("2d");
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, 760, 158);
    ctx.filter = "grayscale(1) invert(1) contrast(1.7)";
    ctx.drawImage(
      original,
      original.width * 0.73,
      original.height * 0.941,
      original.width * 0.226,
      original.height * 0.032,
      20,
      12,
      720,
      134,
    );
  }
  // Conserva las coordenadas del texto sin mostrar al OCR las reglas o el dibujo.
  if (formatos[formato]) {
    const bandas = document.createElement("canvas");
    bandas.width = imagen.width;
    bandas.height = imagen.height;
    const ctx = bandas.getContext("2d");
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, bandas.width, bandas.height);
    // En Pokémon los ataques también ayudan a distinguir impresiones.
    const zonas =
      formato === "carta"
        ? [
            [0, 0.24],
            [0.48, 1],
          ]
        : formatos[formato].zonas;
    for (const [a, b] of zonas) {
      const y = Math.floor(a * imagen.height),
        h = Math.ceil(b * imagen.height) - y;
      ctx.drawImage(imagen, 0, y, imagen.width, h, 0, y, imagen.width, h);
    }
    // Acentuar las letras oscuras sobre fondos claros y las claras sobre oscuros.
    const realce = ctx.getImageData(0, 0, bandas.width, bandas.height);
    const pix = realce.data;
    for (let i = 0; i < pix.length; i += 4) {
      const gris = (pix[i] + 2 * pix[i + 1] + pix[i + 2]) / 4;
      pix[i] = pix[i + 1] = pix[i + 2] = (gris - 128) * 1.8 + 128;
    }
    ctx.putImageData(realce, 0, 0);
    imagen = bandas;
  }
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
      tessedit_pageseg_mode:
        formato === "pieSW"
          ? T.PSM.SINGLE_LINE
          : formato === "titulo"
            ? T.PSM.SINGLE_BLOCK
            : T.PSM.SPARSE_TEXT,
      user_defined_dpi: "240",
    });
    const { data } = await worker.recognize(
      imagen,
      {},
      { blocks: true, text: false },
    );
    const lineas = (data.blocks || []).flatMap((b) =>
      b.paragraphs.flatMap((p) =>
        p.lines.map((l) => ({
          text: l.text,
          confidence: l.confidence,
          alto: l.bbox.y1 - l.bbox.y0,
          y: l.bbox.y0 / imagen.height,
        })),
      ),
    );
    if (formato === "pieSW")
      return lineas.map((l) => ({ ...l, y: 0.95, soloCatalogo: true }));
    // Las letras claras o de color sobre fondos ilustrados suelen desaparecer
    // al convertir la portada a gris. Aislar tinta clara y colores saturados.
    if (formato === "portada" || formato === "comic" || formato === "titulo") {
      signal.throwIfAborted();
      const tinta = document.createElement("canvas");
      tinta.width = Math.min(1000, imagen.width);
      tinta.height = Math.max(
        1,
        Math.round((imagen.height * tinta.width) / imagen.width),
      );
      const ctx = tinta.getContext("2d");
      ctx.drawImage(original, 0, 0, tinta.width, tinta.height);
      const pix = ctx.getImageData(0, 0, tinta.width, tinta.height);
      for (let i = 0; i < pix.data.length; i += 4) {
        const { data: d } = pix;
        const max = Math.max(d[i], d[i + 1], d[i + 2]),
          min = Math.min(d[i], d[i + 1], d[i + 2]);
        d[i] =
          d[i + 1] =
          d[i + 2] =
            min > 207 || (max > 145 && max - min > 125) ? 0 : 255;
      }
      ctx.putImageData(pix, 0, 0);
      const otra = await worker.recognize(
        tinta,
        {},
        { blocks: true, text: false },
      );
      for (const b of otra.data.blocks || [])
        for (const p of b.paragraphs)
          for (const l of p.lines) {
            const y = l.bbox.y0 / tinta.height;
            if (
              l.confidence >= 50 &&
              !lineas.some(
                (a) =>
                  normal(a.text) === normal(l.text) && Math.abs(y - a.y) < 0.04,
              )
            )
              lineas.push({
                text: l.text,
                confidence: l.confidence,
                y,
                alto: ((l.bbox.y1 - l.bbox.y0) * imagen.height) / tinta.height,
              });
          }
    }
    // En cartas de One Piece el nombre suele estar en la banda inferior.
    // Probar esa línea aislada y la cabecera de Pokémon con un fondo uniforme.
    if (formato === "carta" || formato === "coleccion") {
      await worker.setParameters({ tessedit_pageseg_mode: T.PSM.SINGLE_LINE });
      for (const [x, y, w, h, clara, zonaMagic] of [
        [0.092, 0.863, 0.816, 0.058, true],
        // Referencia de One Piece y crédito al pie de Unlimited.
        [0.746, 0.932, 0.144, 0.026, true],
        [0.761, 0.935, 0.118, 0.022, true],
        [0.095, 0.945, 0.3, 0.023, true],
        [0.735, 0.944, 0.215, 0.027, true],
        [0.17, 0.063, 0.757, 0.046, false],
        [0.21, 0.115, 0.68, 0.02, false],
        [0.125, 0.03, 0.58, 0.066, false],
        // Magic imprime la rareza y el número sobre la colección y el crédito.
        [0.074, 0.052, 0.725, 0.046, false, "titulo"],
        [0.058, 0.932, 0.163, 0.018, true, "numero"],
        [0.057, 0.952, 0.47, 0.021, true, "credito"],
      ]) {
        signal.throwIfAborted();
        const franja = document.createElement("canvas");
        franja.width = 790;
        const alto = Math.max(
          1,
          Math.round((750 * h * original.height) / (original.width * w)),
        );
        if (alto > 200) continue;
        franja.height = alto + 30;
        const ctx = franja.getContext("2d");
        ctx.fillStyle = "#fff";
        ctx.fillRect(0, 0, franja.width, franja.height);
        ctx.drawImage(
          original,
          x * original.width,
          y * original.height,
          w * original.width,
          h * original.height,
          20,
          15,
          750,
          alto,
        );
        const pix = ctx.getImageData(20, 15, 750, alto),
          d = pix.data;
        for (let i = 0; i < d.length; i += 4) {
          const tinta = clara
            ? d[i] > 155 && d[i + 1] > 135
            : d[i] + d[i + 1] * 2 + d[i + 2] < 390;
          d[i] = d[i + 1] = d[i + 2] = tinta ? 0 : 255;
        }
        ctx.putImageData(pix, 20, 15);
        const { data } = await worker.recognize(franja);
        if (data.text.trim())
          lineas.push({
            text: data.text.trim(),
            confidence: data.confidence,
            alto: (alto * original.width * w) / 750,
            y,
            soloCatalogo: true,
            zonaMagic,
          });
      }
      if (
        lineas.some((l) =>
          /\b(?:leader|character|pirates|life|don|one piece|once per turn|activate)|(?:[0o]p|st|eb|prb)\d{2}[- –—]\d{3}/i.test(
            l.text,
          ),
        )
      ) {
        const lateral = await leerLateral(original, worker, signal);
        if (lateral.text) lineas.push(lateral);
      }
    }
    // Si el pie quedó unido al borde de la carta, probarlo como bloque aparte.
    if (
      formato === "carta" &&
      !lineas.some((l) => credito.test(l.text.trim()) && l.confidence >= 55)
    ) {
      signal.throwIfAborted();
      const pie = document.createElement("canvas");
      const x = Math.round(imagen.width * 0.04),
        y = Math.round(imagen.height * formatos.carta.zonas[1][0]);
      pie.width = imagen.width - 2 * x;
      pie.height = Math.max(1, Math.round(imagen.height * 0.97) - y);
      pie.getContext("2d").drawImage(imagen, -x, -y);
      await worker.setParameters({ tessedit_pageseg_mode: T.PSM.SINGLE_BLOCK });
      const extra = await worker.recognize(
        pie,
        {},
        { blocks: true, text: false },
      );
      for (const b of extra.data.blocks || [])
        for (const p of b.paragraphs)
          for (const l of p.lines) {
            if (credito.test(l.text.trim()))
              lineas.push({
                text: l.text,
                confidence: l.confidence,
                y: (y + l.bbox.y0) / imagen.height,
                alto: l.bbox.y1 - l.bbox.y0,
              });
          }
    }
    return lineas;
  } finally {
    signal.removeEventListener("abort", parar);
    await worker.terminate();
  }
}
