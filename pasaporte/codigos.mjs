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
  if (/^(978|979[1-9])/.test(codigo)) return "comic";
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
async function buscarLibro(codigo, signal) {
  let caidos = 0;
  try {
    const clave = "ISBN:" + codigo;
    const datos = await consultarLibro(
      "https://openlibrary.org/api/books?bibkeys=" +
        clave +
        "&format=json&jscmd=data",
      signal,
    );
    const libro = datos[clave];
    const titulo = unir(libro?.title, libro?.subtitle);
    if (titulo)
      return {
        titulo,
        fuente: "Open Library · Comprueba el tomo y la edición.",
      };
  } catch (e) {
    if (signal?.aborted) throw e;
    caidos++;
  }
  try {
    const datos = await consultarLibro(
      "https://www.googleapis.com/books/v1/volumes?q=isbn:" +
        codigo +
        "&maxResults=1&fields=items(volumeInfo(title,subtitle,industryIdentifiers))",
      signal,
    );
    const volumen = datos.items?.[0]?.volumeInfo;
    const ids = volumen?.industryIdentifiers;
    if (ids?.length && !ids.some((id) => ean(id.identifier) === codigo))
      return null;
    const titulo = unir(volumen?.title, volumen?.subtitle);
    if (titulo)
      return {
        titulo,
        fuente: "Google Books · Comprueba el tomo y la edición.",
      };
  } catch (e) {
    if (signal?.aborted) throw e;
    caidos++;
  }
  if (caidos === 2) throw Error();
  return null;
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
    const codigo = ean(texto);
    if (!codigo || !aceptar(codigo) || (tipo && tipoCodigo(codigo) !== tipo))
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
      if (votos.size) return ganador();
    } catch {
      /* El lector nativo no pudo con este fotograma; sigue el de respaldo. */
    }
  }
  const z = await (zxing ??= import("./vendor/zxing.mjs"));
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
      return sumar(lector.decode(bits, hints).getText());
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
