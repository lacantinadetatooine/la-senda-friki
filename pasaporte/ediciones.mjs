import { normal } from "./coincidencias.mjs";
const clave = (t) => normal(t).replaceAll(" ", "");
const unico = (a) => (new Set(a).size === 1 ? a[0] : "");

export function conEdicion(f, datos, lineas = []) {
  if (
    !datos?.sets ||
    !f?.titulo ||
    !["Star Wars", "One Piece"].includes(f.obra)
  )
    return f;
  const op = f.obra === "One Piece",
    titulo = clave(f.titulo);
  const filas = op
    ? Object.entries(datos.op)
        .filter(
          ([id, [t]]) => clave(t) === titulo && (!f.codigo || id === f.codigo),
        )
        .map(([id, [, firma]]) => [id.split("-")[0], id, firma])
    : datos.sw
        .filter(
          ([, , t, , sub]) =>
            clave(t) === titulo && (!f.sub || clave(sub) === clave(f.sub)),
        )
        .map(([set, num, , firma]) => [set, set + " " + num, firma]);
  if (!filas.length) return f;
  const pie = lineas
    .filter((l) => l.y > (op ? 0.74 : 0.9) && l.confidence >= 40)
    .map((l) => normal(l.text).replace(/\b1c(\d{2})\b/g, "ic$1"))
    .join(" ");
  const porFirma = f.firma
    ? filas.filter(([, , a]) => clave(a) === clave(f.firma))
    : filas;
  if (!porFirma.length) return f;
  const porSet = porFirma.filter(([set, id]) =>
    op
      ? clave(pie).includes(clave(id.split("_")[0]))
      : (" " + pie + " ").includes(" " + normal(set) + " "),
  );
  const candidatas = porSet.length ? porSet : porFirma;
  const coleccion = unico(candidatas.map(([s]) => datos.sets[s] || ""));
  const firma =
    f.firma ||
    (!op && porSet.length ? unico(candidatas.map(([, , a]) => a)) : "");
  const opciones = new Map();
  for (const [set, id, autor] of candidatas) {
    const codigo = op ? id : set;
    const opcion = {
      ...f,
      codigo,
      firma: autor,
      coleccion: datos.sets[set] || "",
    };
    opciones.set([set, autor].join("/"), opcion);
  }
  return {
    ...f,
    firma,
    coleccion,
    opciones:
      (!coleccion || !firma) && opciones.size > 1 && !f.marcaLateral
        ? [...opciones.values()].slice(0, 12)
        : [],
  };
}

// Si existe un título completo, conservarlo frente a una cifra contradictoria
// o una lectura descartada que la segunda biblioteca aceptaría por el número.
export function porTitulo(lineas, datos) {
  if (!datos) return null;
  const arriba = new Set(),
    abajo = new Set();
  for (const l of lineas) {
    if (l.lateral || l.confidence < 58 || l.zonaMagic) continue;
    const k = clave(l.text);
    if (l.y < 0.24 && k.length >= 9) arriba.add(k);
    if (l.y >= 0.8 && l.y <= 0.93 && k.length >= 6) abajo.add(k);
  }
  const candidatos = [];
  if (arriba.size)
    for (const [, , titulo, autor] of datos.sw) {
      if (arriba.has(clave(titulo)))
        candidatos.push([titulo, autor, "Star Wars"]);
    }
  if (abajo.size)
    for (const [titulo, autor] of Object.values(datos.op)) {
      if (abajo.has(clave(titulo)))
        candidatos.push([titulo, autor, "One Piece"]);
    }
  const titulo = unico(candidatos.map((c) => c[0])),
    obra = unico(candidatos.map((c) => c[2]));
  if (!titulo || !obra) return null;
  return {
    tipo: "carta",
    titulo,
    obra,
    catalogo: true,
    firma: unico(candidatos.map((c) => c[1])),
  };
}
export function tituloCoincide(a, b) {
  return clave(a) === clave(b);
}
