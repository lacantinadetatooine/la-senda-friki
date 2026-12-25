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
  const clave = "ISBN:" + codigo;
  const r = await fetch(
    "https://openlibrary.org/api/books?bibkeys=" +
      clave +
      "&format=json&jscmd=data",
    { signal, credentials: "omit", referrerPolicy: "no-referrer" },
  );
  if (!r.ok) throw Error();
  const libro = (await r.json())[clave];
  if (typeof libro?.title !== "string" || !libro.title.trim()) return null;
  const titulo = [libro.title, libro.subtitle]
    .filter((x) => typeof x === "string" && x.trim())
    .join(" · ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 100);
  return { titulo, fuente: "Open Library · Comprueba el tomo y la edición." };
}

// Un UPC-A tiene la misma representación óptica que el EAN-13 con cero inicial.
export async function decodificar(imagen, directo = false) {
  const z = await import("./vendor/zxing.mjs");
  const lector = new z.Reader();
  const hints = new Map([[z.Hint.TRY_HARDER, !directo]]);
  const w = imagen.videoWidth || imagen.naturalWidth || imagen.width;
  const h = imagen.videoHeight || imagen.naturalHeight || imagen.height;
  if (!w || !h) return "";
  const lienzo = document.createElement("canvas");
  const ctx = lienzo.getContext("2d", { willReadFrequently: true });
  const escala = Math.min(1, (directo ? 1280 : 2200) / Math.max(w, h));
  for (const giro of directo ? [false] : [false, true]) {
    const ancho = giro ? h : w,
      alto = giro ? w : h;
    lienzo.width = Math.round(ancho * escala);
    lienzo.height = Math.round(
      (directo ? Math.min(alto, ancho * 0.5) : alto) * escala,
    );
    ctx.translate(lienzo.width / 2, lienzo.height / 2);
    if (giro) ctx.rotate(Math.PI / 2);
    ctx.scale(escala, escala);
    ctx.drawImage(imagen, -w / 2, -h / 2, w, h);
    const pix = ctx.getImageData(0, 0, lienzo.width, lienzo.height);
    const fuente = new z.Source(
      new Int32Array(pix.data.buffer),
      pix.width,
      pix.height,
    );
    try {
      const numero = ean(
        lector.decode(new z.Bitmap(new z.Binarizer(fuente)), hints).getText(),
      );
      if (numero) return numero;
    } catch {
      /* No hay una fila decodificable en esta orientación. */
    }
  }
  return "";
}
