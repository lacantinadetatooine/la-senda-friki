// Los libros comparten datos bibliográficos, códigos y firmas con los cómics.
// Una decisión manual prevalece sobre la clasificación de las fichas antiguas.
export function esNovela(ficha, titulo = ficha?.titulo || "") {
  if (ficha?.seccion) return ficha.seccion === "libro";
  return /^novela(?:\s*·|$)/i.test(ficha?.formato || "") ||
    /\(novela(?: ligera)?\)/i.test(titulo) ||
    /^(?:9788416090105|9788416543854|9791387919276)$/.test(ficha?.codigo || "");
}

export function tipoVisible(pieza) {
  return pieza.tipo === "comic" && esNovela(pieza.comic, pieza.titulo)
    ? "libro"
    : pieza.tipo;
}

export function fichaGuardada(ficha, libro) {
  if (!libro && !ficha) return null;
  return { creditos: [], ...ficha, seccion: libro ? "libro" : "comic" };
}

export function portadaAlternativa(titulo) {
  return /\b(?:(?:portada|cubierta) (?:alternativa|variante)|variant cover|cover variant)\b/i.test(titulo);
}
