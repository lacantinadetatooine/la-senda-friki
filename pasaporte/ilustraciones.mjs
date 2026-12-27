import { cargarMagic, porIlustracionMagic } from "./magic.mjs?v=36";
import { cargarArtistas, porIlustracion } from "./artistas.mjs?v=23";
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
      let n = 0,
        minY = Infinity,
        maxY = 0;
      for (const p of pares) {
        const dx = p.u - (r * p.x - s * p.y + tx),
          dy = p.v - (s * p.x + r * p.y + ty);
        if (dx * dx + dy * dy < 49) {
          n++;
          minY = Math.min(minY, p.y);
          maxY = Math.max(maxY, p.y);
        }
      }
      if (maxY - minY >= 50) mejor = Math.max(mejor, n);
    }
  return mejor;
}
// Para miles de ilustraciones, preseleccionar por palabras de 16 bits
// de los descriptores ORB. La decisión final sigue exigiendo que coincidan
// las distancias y las posiciones relativas de los puntos en la foto.
function preseleccion(patrones) {
  const bandas = 8,
    cabezas = new Int32Array(bandas * 65536),
    frecuencia = new Uint16Array(cabezas.length);
  const total = patrones.reduce((n, p) => n + p.datos.length / 18, 0);
  const siguiente = new Int32Array(total * bandas + 1),
    indice = new Uint16Array(siguiente.length),
    offset = new Uint16Array(siguiente.length);
  let pos = 0;
  patrones.forEach(({ datos }, id) => {
    for (let i = 2; i < datos.length; i += 18)
      for (let k = 0; k < bandas; k++) {
        const h = k * 65536 + datos[i + k * 2];
        indice[++pos] = id;
        offset[pos] = i;
        siguiente[pos] = cabezas[h];
        cabezas[h] = pos;
        frecuencia[h]++;
      }
  });
  return (foto) => {
    const votos = new Uint16Array(patrones.length);
    const visto = new Int32Array(patrones.length);
    for (let i = 2; i < foto.length; i += 18)
      for (let k = 0; k < bandas; k++) {
        const h = k * 65536 + foto[i + k * 2];
        if (frecuencia[h] > 60) continue;
        for (let p = cabezas[h]; p; p = siguiente[p]) {
          const id = indice[p];
          if (visto[id] === i) continue;
          const desc = patrones[id].datos;
          let d = 0;
          for (let j = 0; j < 16 && d < 60; j++)
            d += peso[desc[offset[p] + j] ^ foto[i + j]];
          if (d >= 60) continue;
          votos[id] += d < 35 ? 6 : d < 49 ? 3 : 1;
          visto[id] = i;
        }
      }
    return Array.from(votos.keys())
      .filter((i) => votos[i] >= 5)
      .sort((a, b) => votos[b] - votos[a])
      .slice(0, 18);
  };
}
let lote;
async function indiceCartas() {
  if (!lote)
    lote = Promise.all(
      ["huellas.json", "huellas.bin"].map(async (path) => {
        const r = await fetch(new URL("./" + path + "?v=36", import.meta.url), {
          signal: AbortSignal.timeout(8500),
        });
        if (!r.ok) throw Error();
        return path.endsWith("bin")
          ? new Uint16Array(await r.arrayBuffer())
          : r.json();
      }),
    )
      .then(async ([ids, datos]) => {
        // Si el marco cambia y la ilustración es la misma, ambas huellas
        // respaldan la misma ficha. No inferir el acabado a partir del dibujo.
        const catalogo = await cargarArtistas();
        if (!catalogo) throw Error();
        const grupos = new Map();
        for (const [set, num, titulo, firma, sub] of catalogo.sw) {
          if (!firma) continue;
          const id = set + "-" + num + "-b";
          const grupo = JSON.stringify([set, titulo, firma, sub]);
          grupos.set(
            id,
            grupos.has(id) && grupos.get(id) !== grupo ? null : grupo,
          );
        }
        let fin = 0;
        const patrones = ids.map(([id, n]) => {
          const inicio = fin;
          fin += n * 18;
          return {
            id,
            grupo: grupos.get(id),
            datos: datos.subarray(inicio, fin),
          };
        });
        if (fin !== datos.length) throw Error();
        return { patrones };
      })
      .catch(() => {
        lote = null;
        return null;
      });
  return lote;
}
export async function buscar(imagen, patrones, signal, elegir = null) {
  const proporcion = imagen.width / imagen.height;
  if (proporcion > 1.65 || proporcion < 0.3) return null;
  const resultados = patrones.map((p) => ({
    id: p.id,
    grupo: p.grupo ?? p.id,
    n: 0,
  }));
  for (const escala of [410, 305, 540, 680]) {
    // Permitir omitir la búsqueda entre escalas en móviles lentos.
    await new Promise((resolve) => setTimeout(resolve, 0));
    if (signal?.aborted) return null;
    const ancho = Math.round(escala * Math.max(1, proporcion * 1.4));
    const foto = puntos(imagen, ancho);
    for (const i of elegir ? elegir(foto) : patrones.keys()) {
      const n = comparar(patrones[i].datos, foto, ancho, ancho / proporcion);
      resultados[i].n = Math.max(resultados[i].n, n);
    }
    if (resultados.some((p) => p.n >= (elegir ? 28 : 14))) break;
  }
  resultados.sort((a, b) => b.n - a.n);
  const a = resultados[0];
  const b = resultados.find((item) => item.grupo !== a?.grupo);
  return a && a.n >= (elegir ? 10 : 7) && a.n >= (b?.n ?? 0) + 3 ? a.id : null;
}

// Para una pieza ya guardada solo se comparan los códigos compatibles.
// Una coincidencia de dibujo no determina si es foil o promocional.
export async function codigoPorArte(imagen, ids) {
  const indice = await indiceCartas();
  if (!indice) return null;
  const codigos = new Set(ids);
  const candidatas = indice.patrones.filter((p) => codigos.has(p.id));
  if (candidatas.length !== codigos.size) return null;
  return buscar(imagen, candidatas);
}

const catalogos = new Map();
async function cargar(tipo) {
  const fuentes = ["./referencias-extra.json", "./referencias-20.json"];
  if (tipo === "comic" || tipo === "auto")
    fuentes.push("./portadas-comic.json?v=37");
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
        isbn: c.isbn,
        id: JSON.stringify([titulo, firma, c.isbn]),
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
  if (!c && tipo !== "comic" && !signal.aborted) {
    const [indice, datos] = await Promise.all([
      indiceCartas(),
      cargarArtistas(),
    ]);
    if (!indice || !datos || signal.aborted) return null;
    indice.elegir ??= preseleccion(indice.patrones);
    const ref = await buscar(imagen, indice.patrones, signal, indice.elegir);
    if (!ref) return null;
    if (ref.startsWith("MTG-"))
      return porIlustracionMagic(ref, await cargarMagic());
    const ficha = porIlustracion(ref, datos);
    if (ficha && Object.hasOwn(datos.op, ref))
      return { ...ficha, ilustracion: true, codigo: ref };
    return ficha ? { ...ficha, ilustracion: true } : null;
  }
  if (!c) return null;
  return {
    tipo: c.tipo,
    ...(c.isbn ? { isbn: c.isbn } : {}),
    titulo: c.titulo,
    obra: c.obra,
    firma: c.firma,
    ilustracion: true,
  };
}
