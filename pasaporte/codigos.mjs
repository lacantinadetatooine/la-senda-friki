import catalogo from "./catalogo-es.mjs?v=44";
import verificadas from "./fichas-comic.mjs?v=37";
import { normal } from "./coincidencias.mjs";
import { fichaFunko } from "./fichas-funko.mjs";
// Canoniza UPC-A como EAN-13, conservando ceros iniciales.
export function ean(valor) {
  const s = String(valor ?? "").replace(/[\s-]/g, "");
  if (!/^\d{12,13}$/.test(s) || /^0+$/.test(s)) return "";
  const digitos = s.padStart(13, "0");
  const suma = [...digitos].reduce(
    (n, d, i) => n + Number(d) * (i % 2 ? 3 : 1),
    0,
  );
  return suma % 10 === 0 ? digitos : "";
}

// En cajas Funko se admite además la referencia de la base (Item No.).
// El número de colección del frontal no identifica un producto por sí solo.
export function normalizarCodigo(valor, tipo) {
  const s = String(valor ?? "").trim();
  if (tipo === "comic") {
    const d = s
      .replace(/^ISBN(?:-1[03])?:?\s*/i, "")
      .replace(/[\s-]/g, "")
      .toUpperCase();
    if (/^\d{9}[\dX]$/.test(d)) {
      const control = [...d].reduce(
        (a, c, i) => a + (c === "X" ? 10 : Number(c)) * (10 - i),
        0,
      );
      if (control % 11 || /^0+$/.test(d)) return "";
      const base = "978" + d.slice(0, 9);
      return (
        base +
        ((10 -
          ([...base].reduce((a, c, i) => a + Number(c) * (i % 2 ? 3 : 1), 0) %
            10)) %
          10)
      );
    }
    for (const n of [13, 12]) {
      const numero = ean(d.slice(0, n)),
        extra = d.slice(n);
      if (!numero || !/^(\d{2}|\d{5})?$/.test(extra)) continue;
      if (/^97[89]/.test(numero)) return numero;
      if (tipoCodigo(numero) === "comic") return numero + extra;
    }
    return "";
  }
  return tipo === "funko" && /^\d{5}$/.test(s) ? s : ean(s);
}
export function codigoEnTexto(lineas) {
  const codigos = new Set(),
    refs = new Set();
  for (const l of lineas) {
    if (l.confidence < 50) continue;
    const texto = l.text.trim();
    const item = texto.match(
      /\b[iIl1]tem\s*(?:n[o0º°]|#)\s*[.:#-]*\s*(\d{5})(?!\d)/i,
    );
    if (item) refs.add(item[1]);
    for (const grupo of texto.matchAll(
      /(?:^|[^\d])((?:\d[ -]*){11,12}\d)(?!\d)/g,
    )) {
      const id = ean(grupo[1]);
      if (id && tipoCodigo(id) === "funko") codigos.add(id);
    }
  }
  if (codigos.size > 1 || refs.size > 1) return "";
  const [codigo] = codigos,
    [ref] = refs;
  if (codigo && ref && codigo.slice(7, 12) !== ref) return "";
  return codigo || ref || "";
}
export function tipoCodigo(codigo) {
  if (/^\d{5}$/.test(codigo)) return "funko";
  if (/^0(?:889698|849803|830395)/.test(codigo)) return "funko";
  if (/^(?:978|979[1-9]|977|0\d{12})/.test(codigo)) return "comic";
  return "";
}

const unir = (titulo, subtitulo) =>
  [titulo, subtitulo]
    .filter((x) => typeof x === "string" && x.trim())
    .join(" · ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 100);

// Reservar tiempo para la segunda fuente incluso si la primera no responde.
async function consultarLibro(url, signal) {
  const control = new AbortController();
  const cancelar = () => control.abort();
  if (signal?.aborted) throw signal.reason;
  signal?.addEventListener("abort", cancelar, { once: true });
  const plazo = setTimeout(cancelar, 4000);
  try {
    const r = await fetch(url, {
      signal: control.signal,
      credentials: "omit",
      referrerPolicy: "no-referrer",
    });
    if (!r.ok) throw Error();
    return await r.json();
  } finally {
    clearTimeout(plazo);
    signal?.removeEventListener("abort", cancelar);
  }
}
// Conserva las fichas revisadas a mano cuando el índice editorial repite una edición.
const fichas = [...verificadas];
const codigos = new Map(fichas.map((f) => [f.codigo, f]));
const porRef = new Map();
const urls = new Set(fichas.map((f) => f.url));
for (const [
  referencia,
  codigo,
  titulo,
  editorial,
  obra,
  fecha,
  formato,
  creditos,
  imagen,
  ruta,
  paginas,
] of catalogo) {
  if (codigo && codigos.has(codigo)) continue;
  const planeta = referencia.startsWith("p"),
    mil = referencia.startsWith("m");
  const url = planeta
    ? "https://www.planetadelibros.com/libro-" +
      ruta +
      "/" +
      referencia.slice(1)
    : mil
      ? "https://www.milcomics.com/" + ruta
      : ruta;
  if (urls.has(url)) continue;
  const portada = !imagen
    ? ""
    : planeta && imagen.startsWith("/")
      ? "https://proassetspdlcom.cdnstatics2.com" + imagen
      : mil
        ? "https://www.milcomics.com/" + imagen
        : imagen;
  const f = {
    referencia,
    codigo,
    titulo,
    editorial,
    obra,
    fecha,
    formato,
    creditos,
    portada,
    url,
    paginas,
    fuente: mil ? "MilCómics" : editorial,
  };
  fichas.push(f);
  porRef.set(referencia, f);
  if (codigo) codigos.set(codigo, f);
}
export const porCodigoComic = (codigo) =>
  codigo ? codigos.get(codigo) : undefined;
export const porReferenciaComic = (ref) => porRef.get(ref);
// En Panini la misma cabecera se publica con el número en cifras y en letras.
const terminos = (t) =>
  normal(t)
    .replace(/\bcuatro (?=fantastic)/g, "4 ")
    .replace(/\b0+(?=\d)/g, "")
    .split(" ")
    .filter((t) => t && !["n", "nº", "vol"].includes(t));
let personas;
export function sugerenciasCredito(texto) {
  const q = normal(texto);
  if (q.length < 2) return [];
  personas ??= new Map(fichas.flatMap((f) =>
    f.creditos.map(([nombre]) => [normal(nombre), nombre]),
  ));
  const opciones = [];
  for (const [clave, nombre] of personas) {
    if (clave.includes(q)) opciones.push(nombre);
    if (opciones.length === 12) break;
  }
  return opciones;
}
export const esExclusiva = (f) => f?.referencia?.startsWith("x-sdcc26-") === true;
let indice;
function indiceTitulos() {
  return (indice ??= fichas.map((f) => {
    const titulo = terminos(f.titulo);
    const palabras = [
      ...titulo,
      ...(esExclusiva(f) ? terminos("San Diego Comic-Con ComicCon SDCCM Exclusivas Portadas") : []),
      ...terminos(
        [f.obra, f.editorial, f.formato, ...f.creditos.map((c) => c[0])].join(
          " ",
        ),
      ),
    ];
    return { f, titulo, palabras };
  }));
}
export function buscarLocal(texto) {
  const id = normalizarCodigo(texto, "comic");
  if (id) {
    const exacta = porCodigoComic(id);
    return exacta
      ? [exacta]
      : id.length === 13 && id.startsWith("977")
        ? fichas.filter((f) => f.codigo.startsWith(id))
        : [];
  }
  const tokens = terminos(texto).map((t) =>
    t === "novelas" ? "novela" : t === "grapas" ? "grapa" : t,
  );
  if (!tokens.length) return [];
  const porNumero = /^\d+$/.test(tokens.at(-1));
  const resultados = [];
  for (const { f, titulo, palabras } of indiceTitulos()) {
    if (
      !tokens.every((t) =>
        /^\d+$/.test(t)
          ? titulo.includes(t)
          : palabras.some((p) => p.startsWith(t)),
      )
    )
      continue;
    const enTitulo = tokens.every((t) => titulo.includes(t));
    const empieza = tokens.every((t, i) => titulo[i] === t);
    // Las ediciones con el nombre buscado preceden a cruces y secuelas.
    const rango =
      (enTitulo ? 4 : 0) +
      (empieza ? 2 : 0) +
      (porNumero && f.formato === "Grapa" ? 1 : 0) +
      (titulo.length === tokens.length ? 1 : 0) -
      (titulo.includes("ii") && !tokens.includes("ii") ? 3 : 0);
    // Un mismo número puede pertenecer a varias etapas o tener otra portada.
    const mes = /^(\d{2})\/(\d{4})$/.exec(f.fecha);
    const fecha = porNumero && mes ? Number(mes[2] + mes[1]) : 0;
    resultados.push({ f, rango, fecha });
  }
  return resultados
    .sort((a, b) => b.rango - a.rango || b.fecha - a.fecha)
    .map((x) => x.f);
}
// Los apellidos orientan la búsqueda. Nunca deciden por sí solos la edición.
export function porPortada(lineas) {
  const palabras = new Set(
    lineas.filter((l) => l.confidence >= 40).flatMap((l) => terminos(l.text)),
  );
  const candidatos = indiceTitulos()
    .map(({ f, titulo }) => {
      const nombres = new Set(
        f.creditos.map(([n]) => normal(n).split(" ").at(-1)),
      );
      const aciertos = [...nombres].filter(
        (n) => n.length >= 4 && palabras.has(n),
      ).length;
      const pistas = titulo.filter(
        (t) =>
          t.length >= 4 &&
          ![
            "star",
            "wars",
            "doctor",
            "doctora",
            "cover",
            "variant",
            "marvel",
            "comic",
            "comics",
            "planeta",
            "grapa",
            "especial",
            "edicion",
            "historia",
            "super",
            "panini",
            "novela",
            "volumen",
          ].includes(t),
      );
      const coincide = pistas.some((t) => palabras.has(t) && t.length >= 5);
      const afinidad = pistas.filter((t) => palabras.has(t)).length;
      return { f, aciertos, coincide, afinidad };
    })
    .filter((c) => c.aciertos >= 2 || c.coincide)
    .sort(
      (a, b) =>
        b.aciertos - a.aciertos ||
        b.afinidad - a.afinidad ||
        Number(b.coincide) - Number(a.coincide),
    );
  return candidatos.map((c) => c.f);
}
const campos =
  "title,subtitle,industryIdentifiers,authors,publisher,publishedDate,pageCount,language";
const limitar = (s, max = 100) =>
  String(s || "")
    .trim()
    .slice(0, max);
function fichaLibro(v, codigo, fuente) {
  const titulo = unir(v.title, v.subtitle);
  if (!titulo) return null;
  const creditos = new Map();
  for (const c of [...(v.authors || []), ...(v.contributors || [])]) {
    const nombre = limitar(typeof c === "string" ? c : c.name);
    if (
      !nombre ||
      /^(?:various|aa\.? vv\.?|varios autores|marvel various)$/i.test(nombre)
    )
      continue;
    const funcion = normal(c.role);
    const rol = /script|guion|writer/.test(funcion)
      ? "Guion"
      : /colo[u]?r/.test(funcion)
        ? "Color"
        : /cover|portada/.test(funcion)
          ? "Portada"
          : /artist|pencil|ilustr|illustr|dibujo/.test(funcion)
            ? "Dibujo"
            : /translat|traduc/.test(funcion)
              ? "Traducción"
              : limitar(c.role, 35) || "Autoría";
    if (!creditos.has(nombre) || c.role) creditos.set(nombre, rol);
  }
  return {
    tipo: "comic",
    codigo,
    titulo,
    fuente,
    libro: limitar(v.key || v.url).match(/\/books\/(OL\d+M)\b/)?.[1] || "",
    ...(v.google &&
    v.imageLinks?.thumbnail &&
    /^[A-Za-z0-9_-]{5,32}$/.test(v.google)
      ? { google: v.google }
      : {}),
    cubierta: limitar(
      v.cover_i || v.cover?.medium?.match(/\/id\/(\d+)-/)?.[1],
      15,
    ),
    editorial: limitar(v.publisher || v.publishers?.[0]?.name),
    fecha: limitar(v.publishedDate || v.publish_date, 45),
    paginas: limitar(v.pageCount || v.number_of_pages, 6),
    formato: limitar(v.language?.toUpperCase(), 15),
    creditos: [...creditos].slice(0, 32),
  };
}
function identificador(v) {
  return (
    (v.industryIdentifiers || [])
      .map((d) => normalizarCodigo(d.identifier, "comic"))
      .find((k) => /^97[89]/.test(k)) || ""
  );
}
function google(q, max = 1) {
  return (
    "https://www.googleapis.com/books/v1/volumes?q=" +
    q +
    "&maxResults=" +
    max +
    "&fields=items(volumeInfo(" +
    campos +
    "))"
  );
}
async function buscarLibro(codigo, signal, exigirISBN = false) {
  let caidos = 0,
    parcial = null;
  const clave = "ISBN:" + codigo;
  try {
    const datos = await consultarLibro(
      "https://openlibrary.org/api/books?bibkeys=" +
        clave +
        "&format=json&jscmd=data",
      signal,
    );
    if (datos[clave]?.title) {
      parcial = fichaLibro(datos[clave], codigo, "Open Library");
      if (parcial?.creditos.length) return parcial;
    }
  } catch (e) {
    if (signal?.aborted) throw e;
    caidos++;
  }
  try {
    const datos = await consultarLibro(google("isbn:" + codigo), signal);
    const v = datos.items?.[0]?.volumeInfo;
    if (
      v?.title &&
      ((!exigirISBN && !v.industryIdentifiers?.length) ||
        identificador(v) === codigo)
    ) {
      const libro = fichaLibro(
        { ...v, google: datos.items[0].id },
        codigo,
        "Google Books",
      );
      if (!parcial) return libro;
      if (identificador(v) === codigo && libro?.creditos.length)
        return {
          ...parcial,
          creditos: libro.creditos,
          editorial: parcial.editorial || libro.editorial,
          paginas: parcial.paginas || libro.paginas,
          fecha: parcial.fecha || libro.fecha,
          fuente: "Open Library · Google Books",
        };
    }
  } catch (e) {
    if (signal?.aborted) throw e;
    caidos++;
  }
  if (caidos === 2) throw Error();
  return parcial;
}
export async function consultarCreditos(codigo, signal) {
  if (!/^97[89]\d{10}$/.test(codigo) || !ean(codigo)) return null;
  return buscarLibro(codigo, signal, true);
}
// Solo una búsqueda explícita envía texto. El reconocimiento de portada es local.
export async function buscarLibros(q, signal, libro = false) {
  const texto = encodeURIComponent(q.trim().slice(0, 100));
  const servicios = await Promise.allSettled([
    consultarLibro(google(texto, 12), signal),
    consultarLibro(
      "https://openlibrary.org/search.json?title=" +
        texto +
        "&limit=12&fields=key,title,author_name,editions,editions.key,editions.title,editions.isbn,editions.publisher,editions.publish_date,editions.cover_i,editions.language",
      signal,
    ),
  ]);
  if (signal?.aborted) throw signal.reason;
  if (servicios.every((s) => s.status === "rejected")) throw Error();
  const resultados = new Map();
  function agregar(v, fuente) {
    const id = identificador(v);
    const f = porCodigoComic(id) || fichaLibro(v, id, fuente);
    if (!f) return;
    const key = id || f.libro || [f.titulo, f.editorial, f.fecha].join("/");
    if (!resultados.has(key)) resultados.set(key, f);
  }
  for (const i of servicios[0].value?.items || [])
    if (i.volumeInfo)
      agregar({ ...i.volumeInfo, google: i.id }, "Google Books");
  for (const obra of servicios[1].value?.docs || []) {
    const ed = obra.editions?.docs?.[0];
    agregar(
      {
        title: ed?.title || obra.title,
        authors: obra.author_name,
        key: ed?.key,
        cover_i: ed?.cover_i,
        language: ed?.language?.[0],
        publisher: ed?.publisher?.[0],
        publish_date: Array.isArray(ed?.publish_date)
          ? ed.publish_date[0]
          : ed?.publish_date,
        industryIdentifiers: (ed?.isbn || []).map((identifier) => ({
          identifier,
        })),
      },
      "Open Library",
    );
  }
  const opciones = [...resultados.values()];
  // Cuando ya hay cómics con ese título, evita mezclar homónimos de otros géneros.
  const locales = libro ? [] : buscarLocal(q);
  if (locales.length) {
    const editoriales = new Set(
      locales.map((f) => normal(f.editorial)).filter(Boolean),
    );
    const autores = new Set(
      locales.flatMap((f) => f.creditos.map(([n]) => normal(n))),
    );
    return opciones.filter(
      (f) =>
        editoriales.has(normal(f.editorial)) ||
        f.creditos.some(([nombre]) => autores.has(normal(nombre))) ||
        /\b(marvel|dc|dark horse|panini|comic[s]?|manga|image comics|idw|norma editorial|yermo|star wars|graphic novel)\b/.test(
          normal([f.titulo, f.editorial].join(" ")),
        ),
    );
  }
  return opciones;
}
export function codigoComicEnTexto(lineas) {
  const hallados = new Set();
  for (const l of lineas) {
    if (l.confidence < 45) continue;
    const texto = l.text.trim();
    for (const m of texto.matchAll(
      /(?:ISBN(?:-1[03])?\s*:?\s*)?(?:\d[ -]*){9,17}[\dX]/gi,
    )) {
      const codigo = normalizarCodigo(m[0], "comic");
      if (
        codigo &&
        tipoCodigo(codigo) === "comic" &&
        (/ISBN/i.test(m[0]) ||
          /^97[789]/.test(codigo) ||
          porCodigoComic(codigo))
      )
        hallados.add(codigo);
    }
  }
  return hallados.size === 1 ? [...hallados][0] : "";
}
export async function buscarCodigo(valor, tipo, signal) {
  const codigo = normalizarCodigo(valor, tipo);
  if (!codigo || tipoCodigo(codigo) !== tipo) return null;
  if (tipo === "funko") {
    const exacta = fichaFunko(codigo);
    if (exacta) return exacta;
    const r = await fetch(new URL("./funko.json", import.meta.url), { signal });
    if (!r.ok) throw Error();
    const ref = codigo.length === 5 ? codigo : codigo.slice(7, 12);
    const titulo = (await r.json())[ref];
    if (!titulo) return null;
    return {
      titulo,
      fuente: "Referencia Funko " + ref + " · Revisa la variante.",
    };
  }
  const local = porCodigoComic(codigo);
  if (local) return { ...local, tipo: "comic" };
  if (!/^97[89]/.test(codigo)) {
    const opciones =
      codigo.length === 13
        ? fichas.filter((f) => f.codigo.startsWith(codigo))
        : [];
    return {
      tipo: "comic",
      codigo,
      opciones,
      fuente: codigo.startsWith("977")
        ? "Publicación periódica"
        : "UPC de grapa",
    };
  }
  return buscarLibro(codigo, signal);
}

// Una lectura con alguna barra mal interpretada supera el dígito de control una de
// cada diez veces, y casi siempre cambia las primeras cifras. Solo se admiten
// ISBN (978/979), revistas (977) y UPC-A (cero inicial).
export function plausible(codigo) {
  return /^(?:97[789]|0)/.test(codigo);
}

// Confirma una lectura cuando se repite en una ventana de tiempo, aunque las
// repeticiones no sean consecutivas (un fotograma borroso no reinicia la cuenta).
export function votar(
  historial,
  codigo,
  ahora = Date.now(),
  { ventana = 2500, minimo = 2 } = {},
) {
  if (codigo) historial.push({ codigo, t: ahora });
  while (historial.length && ahora - historial[0].t > ventana)
    historial.shift();
  return (
    !!codigo && historial.filter((x) => x.codigo === codigo).length >= minimo
  );
}

let zxing, nativo;
// El lector del propio navegador (Chrome y Android) es más rápido y más tolerante
// al desenfoque que el de respaldo en JavaScript.
async function lectorNativo() {
  if (nativo !== undefined) return nativo;
  nativo = null;
  try {
    const Detector = globalThis.BarcodeDetector;
    if (typeof Detector === "function") {
      const admitidos = await Detector.getSupportedFormats();
      const formats = ["ean_13", "upc_a"].filter((f) => admitidos.includes(f));
      if (formats.length) nativo = new Detector({ formats });
    }
  } catch {
    nativo = null;
  }
  return nativo;
}

// Nueve zonas que se solapan, de abajo arriba: el código suele ir en la parte baja.
function teselas(w, h) {
  const tw = w * 0.55,
    th = h * 0.55,
    xs = [0, (w - tw) / 2, w - tw],
    ys = [h - th, (h - th) / 2, 0];
  return ys.flatMap((y) => xs.map((x) => [x, y, tw, th]));
}

// Un UPC-A tiene la misma representación óptica que el EAN-13 con cero inicial.
// En foto se prueba a tamaño casi original (reducir la imagen borra los códigos
// pequeños), con ambas orientaciones y por zonas, hasta agotar el tiempo.
export async function decodificar(
  imagen,
  directo = false,
  {
    aceptar = plausible,
    tipo,
    signal,
    presupuesto = directo ? 900 : 4000,
  } = {},
) {
  const w = imagen.videoWidth || imagen.naturalWidth || imagen.width;
  const h = imagen.videoHeight || imagen.naturalHeight || imagen.height;
  if (!w || !h || signal?.aborted || presupuesto <= 0) return "";
  const inicio = performance.now(),
    votos = new Map();
  const sumar = (texto) => {
    const codigo = normalizarCodigo(texto, tipo);
    if (!codigo || !aceptar(codigo) || (tipo && tipoCodigo(codigo) !== tipo))
      return 0;
    // Un recorte puede cortar el suplemento. No debe invalidar otra lectura completa.
    if (
      tipo === "comic" &&
      codigo.length === 13 &&
      [...votos.keys()].some((v) => v.length > 13 && v.startsWith(codigo))
    )
      return 0;
    votos.set(codigo, (votos.get(codigo) ?? 0) + 1);
    return votos.get(codigo);
  };
  // Sin refuerzo, dos lecturas distintas se contradicen y no se acepta ninguna.
  const ganador = () => {
    const orden = [...votos].sort((a, b) => b[1] - a[1]);
    if (!orden.length || (orden[1] && orden[0][1] === orden[1][1])) return "";
    return orden[0][0];
  };
  const detector = await lectorNativo();
  if (detector) {
    try {
      for (const barras of await detector.detect(imagen))
        sumar(barras.rawValue);
      // Dos etiquetas válidas distintas en el mismo fotograma son ambiguas.
      if (signal?.aborted || votos.size > 1) return "";
      if (
        votos.size &&
        !(
          tipo === "comic" &&
          /^(0|977)/.test(ganador()) &&
          ganador().length === 13
        )
      )
        return ganador();
    } catch {
      /* El lector nativo no pudo con este fotograma; sigue el de respaldo. */
    }
  }
  const z = await (zxing ??= import("./vendor/zxing.mjs?v=37"));
  const lector = new z.Reader(),
    hints = new Map([[z.Hint.TRY_HARDER, true]]),
    lienzo = document.createElement("canvas"),
    ctx = lienzo.getContext("2d", { willReadFrequently: true });
  const intentar = ([sx, sy, sw, sh], lado, giro) => {
    // Evitar lienzos de decenas de megapíxeles en el móvil.
    const k = Math.min(
        lado / Math.max(sw, sh),
        Math.sqrt(8000000 / (sw * sh)),
        3,
      ),
      ancho = Math.max(1, Math.round((giro ? sh : sw) * k)),
      alto = Math.max(1, Math.round((giro ? sw : sh) * k));
    lienzo.width = ancho; // Cambiar el tamaño reinicia la transformación.
    lienzo.height = alto;
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, ancho, alto);
    if (giro) {
      ctx.translate(ancho / 2, alto / 2);
      ctx.rotate(Math.PI / 2);
      ctx.drawImage(
        imagen,
        sx,
        sy,
        sw,
        sh,
        (-sw * k) / 2,
        (-sh * k) / 2,
        sw * k,
        sh * k,
      );
    } else ctx.drawImage(imagen, sx, sy, sw, sh, 0, 0, ancho, alto);
    const pix = ctx.getImageData(0, 0, ancho, alto);
    try {
      const bits = new z.Bitmap(
        new z.Binarizer(
          new z.Source(new Int32Array(pix.data.buffer), ancho, alto),
        ),
      );
      const resultado = lector.decode(bits, hints);
      const base = resultado.getText();
      // ResultMetadataType.UPC_EAN_EXTENSION en ZXing 0.21.3.
      const extra = resultado.getResultMetadata?.()?.get(7);
      if (
        tipo === "comic" &&
        extra &&
        (/^977/.test(base) || (base.startsWith("0") && extra.length === 5))
      ) {
        votos.delete(base);
        return sumar(base + extra);
      }
      return sumar(base);
    } catch {
      return 0; /* No hay una fila decodificable en esta zona. */
    }
  };
  const largo = Math.max(w, h),
    entera = [0, 0, w, h];
  const pasadas = directo
    ? [
        [entera, Math.min(1920, largo)],
        [[w * 0.2, h * 0.2, w * 0.6, h * 0.6], 2400],
      ]
    : [
        [entera, Math.min(4200, largo)],
        ...(largo > 2300 ? [[entera, 2200]] : []),
        ...teselas(w, h).map((t) => [t, 2000]),
      ];
  // En foto, tras la primera lectura se buscan hasta tres intentos de confirmación.
  let tras = 0,
    pausa = performance.now();
  for (const [zona, lado] of pasadas)
    for (const giro of directo ? [false] : [false, true]) {
      if (!directo && performance.now() - pausa > 40) {
        await new Promise((resolve) => setTimeout(resolve, 0));
        pausa = performance.now();
      }
      if (signal?.aborted) return "";
      if (performance.now() - inicio > presupuesto) return ganador();
      intentar(zona, lado, giro);
      if (!votos.size) continue;
      if (directo || [...votos.values()].some((n) => n >= 2) || ++tras >= 3)
        return ganador();
    }
  return ganador();
}
