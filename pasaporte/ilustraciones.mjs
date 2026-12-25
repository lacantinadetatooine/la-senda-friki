import vision from "./vendor/jsfeat.mjs";

// Puntos de interés en la ilustración, evitando títulos, marcos y reglas.
export function puntos(imagen, ancho, patron = false) {
  const alto = Math.round((imagen.height * ancho) / imagen.width);
  const gris = new vision.matrix_t(ancho, alto, vision.U8C1_t);
  const canvas = document.createElement("canvas");
  canvas.width = ancho;
  canvas.height = alto;
  const ctx = canvas.getContext("2d");
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(imagen, 0, 0, ancho, alto);
  vision.imgproc.grayscale(
    ctx.getImageData(0, 0, ancho, alto).data,
    ancho,
    alto,
    gris,
  );
  vision.imgproc.gaussian_blur(gris, gris, 5, 1.3);
  // El detector escribe en puntos preasignados. Crear solo los que utilice.
  const posibles = [];
  vision.yape06.detect(
    gris,
    new Proxy(posibles, {
      get: (lista, i) => lista[i] ?? (lista[i] = { angle: 0 }),
    }),
    18,
  );
  const elegidos = [],
    celdas = new Set();
  for (const p of posibles.sort((a, b) => b.score - a.score)) {
    if (
      patron &&
      (p.x < ancho * 0.14 ||
        p.x > ancho * 0.86 ||
        p.y < alto * 0.19 ||
        p.y > alto * 0.59)
    )
      continue;
    const paso = patron ? 12 : 9;
    const clave = Math.floor(p.x / paso) + 1000 * Math.floor(p.y / paso);
    if (celdas.has(clave)) continue;
    celdas.add(clave);
    elegidos.push(p);
    if (elegidos.length === (patron ? 96 : 720)) break;
  }
  if (!elegidos.length) return new Uint16Array();
  const desc = new vision.matrix_t(32, elegidos.length, vision.U8C1_t);
  vision.orb.describe(gris, elegidos, elegidos.length, desc);
  const salida = new Uint16Array(elegidos.length * 18);
  const bits = new Uint16Array(desc.data.buffer);
  elegidos.forEach(({ x, y }, i) => {
    salida.set([x, y], i * 18);
    salida.set(bits.subarray(i * 16, i * 16 + 16), i * 18 + 2);
  });
  return salida;
}
const peso = new Uint8Array(65536);
for (let i = 1; i < peso.length; i++) peso[i] = peso[i >> 1] + (i & 1);

// Solo admitir correspondencias cercanas, inequívocas y geométricamente coherentes.
function comparar(ref, foto, ancho, alto) {
  const pares = [];
  for (let i = 0; i < ref.length; i += 18) {
    let mejor = 69,
      segundo = 90,
      indice = -1;
    for (let j = 0; j < foto.length; j += 18) {
      let d = 0;
      for (let k = 2; k < 18; k++) {
        d += peso[ref[i + k] ^ foto[j + k]];
        if (d >= segundo) break;
      }
      if (d < mejor) {
        segundo = mejor;
        mejor = d;
        indice = j;
      } else if (d < segundo) segundo = d;
    }
    if (indice >= 0 && mejor < segundo * 0.86)
      pares.push({
        x: ref[i],
        y: ref[i + 1],
        u: foto[indice],
        v: foto[indice + 1],
      });
  }
  let mejor = 0;
  for (const a of pares)
    for (const b of pares) {
      const x = b.x - a.x,
        y = b.y - a.y,
        d = x * x + y * y;
      if (d < 2500) continue;
      const r = (x * (b.u - a.u) + y * (b.v - a.v)) / d,
        s = (x * (b.v - a.v) - y * (b.u - a.u)) / d;
      if (r < 0.7 || r > 1.32 || Math.abs(s) > 0.32) continue;
      const tx = a.u - r * a.x + s * a.y,
        ty = a.v - s * a.x - r * a.y;
      // Evitar identificar otra carta al fondo.
      if (
        Math.abs(tx + 150 * r - 210 * s - ancho / 2) > ancho * 0.24 ||
        Math.abs(ty + 150 * s + 210 * r - alto / 2) > alto * 0.24
      )
        continue;
      let n = 0;
      for (const p of pares) {
        const dx = p.u - (r * p.x - s * p.y + tx),
          dy = p.v - (s * p.x + r * p.y + ty);
        if (dx * dx + dy * dy < 49) n++;
      }
      mejor = Math.max(mejor, n);
    }
  return mejor;
}
export async function buscar(imagen, patrones, signal) {
  const proporcion = imagen.width / imagen.height;
  if (proporcion > 1.65 || proporcion < 0.3) return null;
  const resultados = patrones.map((p) => ({ id: p.id, n: 0 }));
  for (const escala of [410, 305, 540, 680]) {
    // Permitir omitir la búsqueda entre escalas en móviles lentos.
    await new Promise((resolve) => setTimeout(resolve, 0));
    if (signal?.aborted) return null;
    const ancho = Math.round(escala * Math.max(1, proporcion * 1.4));
    const foto = puntos(imagen, ancho);
    for (let i = 0; i < patrones.length; i++) {
      const n = comparar(patrones[i].datos, foto, ancho, ancho / proporcion);
      resultados[i].n = Math.max(resultados[i].n, n);
    }
    if (resultados.some((p) => p.n >= 14)) break;
  }
  resultados.sort((a, b) => b.n - a.n);
  const a = resultados[0];
  const b = resultados.find((item) => item.id !== a?.id);
  return a && a.n >= 7 && a.n >= (b?.n ?? 0) + 3 ? a.id : null;
}

const catalogos = new Map();
async function cargar(tipo) {
  const fuentes = ["./referencias-extra.json", "./referencias-20.json"];
  if (tipo !== "comic") fuentes.push("./lideres-sec.json");
  const filas = await Promise.all(
    fuentes.map(async (url) => {
      const r = await fetch(new URL(url, import.meta.url));
      if (!r.ok) throw Error("Catálogo no disponible");
      return r.json();
    }),
  );
  return filas
    .flat()
    .filter((c) => (c.tipo || "carta") === tipo || tipo === "auto")
    .map((c) => {
      const titulo = c.titulo || c.nombre,
        firma = c.firma ?? c.artista;
      return {
        tipo: c.tipo || "carta",
        id: JSON.stringify([titulo, firma]),
        titulo,
        firma,
        obra: c.obra || "Star Wars",
        datos: new Uint16Array(
          Uint8Array.from(atob(c.patron), (ch) => ch.charCodeAt(0)).buffer,
        ),
      };
    });
}
export async function identificar(imagen, signal, tipo = "carta") {
  if (!catalogos.has(tipo)) catalogos.set(tipo, await cargar(tipo));
  if (signal.aborted) return null;
  const catalogo = catalogos.get(tipo);
  const id = await buscar(imagen, catalogo, signal);
  const c = catalogo.find((item) => item.id === id);
  if (!c) return null;
  return {
    tipo: c.tipo,
    titulo: c.titulo,
    obra: c.obra,
    firma: c.firma,
    ilustracion: true,
  };
}
