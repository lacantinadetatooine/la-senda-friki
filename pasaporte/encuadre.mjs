// Posición de las bandas de lectura, en fracciones del alto de la pieza.
export const formatos = {
  carta: {
    ratio: 63 / 88,
    zonas: [
      [0, 0.24],
      [0.86, 1],
    ],
    guia: "Nombre arriba y crédito al pie. Deja los cuatro bordes dentro del marco.",
  },
  comic: {
    ratio: 0.65,
    zonas: [
      [0, 0.42],
      [0.85, 1],
    ],
    guia: "Incluye la portada completa, con la cabecera y el número visibles.",
  },
  funko: {
    ratio: 0.78,
    zonas: [
      [0, 0.23],
      [0.69, 1],
    ],
    guia: "Enseña el frontal de la caja con la serie arriba y el nombre abajo.",
  },
};
const limitar = (v, min, max) => Math.max(min, Math.min(v, max));

// El visor y el recorte comparten la misma transformación en píxeles de origen.
export function calcular(
  ancho,
  alto,
  w,
  h,
  ratio,
  zoom,
  x = 0,
  y = 0,
  fija = false,
) {
  const mw = Math.min(w * 0.9, h * 0.9 * ratio),
    mh = mw / ratio;
  const escala =
    (fija ? Math.max(mw / ancho, mh / alto) : Math.max(w / ancho, h / alto)) *
    zoom;
  const dx = limitar(x, -(ancho * escala - mw) / 2, (ancho * escala - mw) / 2);
  const dy = limitar(y, -(alto * escala - mh) / 2, (alto * escala - mh) / 2);
  const left = (w - ancho * escala) / 2 + dx,
    top = (h - alto * escala) / 2 + dy;
  const marco = [(w - mw) / 2, (h - mh) / 2, mw, mh];
  return {
    dx,
    dy,
    marco,
    destino: [left, top, ancho * escala, alto * escala],
    origen: [
      (marco[0] - left) / escala,
      (marco[1] - top) / escala,
      mw / escala,
      mh / escala,
    ],
  };
}

// Muestra de luminancia que incluye un margen exterior de un 8 % por lado.
// Son indicios de calidad del encuadre, no una medida de distancia física.
export function evaluar(pix, n, anterior) {
  const gris = new Uint8Array(n * n);
  let luz = 0,
    blancos = 0,
    mov = 0,
    detalle = 0;
  for (let i = 0; i < gris.length; i++) {
    const j = i * 4;
    const v = (gris[i] = (pix[j] + 2 * pix[j + 1] + pix[j + 2]) >> 2);
    luz += v;
    if (v > 249) blancos++;
    if (anterior) mov += Math.abs(v - anterior[i]);
    if (
      i >= n &&
      i % n &&
      (Math.abs(v - gris[i - 1]) > 32 || Math.abs(v - gris[i - n]) > 32)
    )
      detalle++;
  }
  // Comprobar que hay un borde continuo cerca de cada lado del marco.
  const bordes = [0, 0, 0, 0],
    inicio = Math.round(n * 0.16),
    fin = n - inicio;
  for (let p = inicio; p < fin; p++) {
    let lados = [false, false, false, false];
    for (let q = Math.round(n * 0.04); q <= Math.round(n * 0.15); q++) {
      const a = p * n + q,
        b = p * n + n - 1 - q,
        c = q * n + p,
        d = (n - 1 - q) * n + p;
      if (Math.abs(gris[a] - gris[a - 2]) > 31) lados[0] = true;
      if (Math.abs(gris[b] - gris[b + 2]) > 31) lados[1] = true;
      if (Math.abs(gris[c] - gris[c - 2 * n]) > 31) lados[2] = true;
      if (Math.abs(gris[d] - gris[d + 2 * n]) > 31) lados[3] = true;
    }
    lados.forEach((v, i) => {
      if (v) bordes[i]++;
    });
  }
  const total = n * n;
  let aviso = "";
  if (luz / total < 43) aviso = "Busca un poco más de luz.";
  else if (blancos / total > 0.36) aviso = "Mucha luz. Evita los reflejos.";
  else if (detalle / total < 0.026) aviso = "Acércate y enfoca las letras.";
  else if (!anterior || mov / total > 6) aviso = "Mantén el móvil quieto.";
  else if (bordes.some((x) => x < (fin - inicio) * 0.58))
    aviso = "Ajusta los cuatro bordes al marco.";
  return { gris, aviso };
}
