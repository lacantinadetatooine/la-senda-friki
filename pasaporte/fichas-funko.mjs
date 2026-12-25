// Referencias comprobadas en el embalaje. Independientes del índice
// de la tienda, que puede omitir figuras retiradas de la venta.
const fichas = [
  {
    ean: "0889698835886",
    nombre: "Galactus",
    numero: "1519",
    obra: "Los 4 Fantásticos · Marvel",
    serie: /\b(?:fantastic\s*(?:four|4)|4 fantasticos|four first steps)\b/,
  },
];
function datos(f) {
  return {
    tipo: "funko",
    titulo: f.nombre + " · #" + f.numero,
    obra: f.obra,
    fuente: "Referencia Funko " + f.ean.slice(7, 12),
  };
}
export function fichaFunko(codigo) {
  const f = fichas.find(
    (f) => f.ean === codigo || f.ean.slice(7, 12) === codigo,
  );
  return f ? datos(f) : null;
}
export function frontalFunko(texto) {
  const posibles = fichas.filter(
    (f) =>
      texto.split(" ").includes(f.numero) &&
      ((" " + texto + " ").includes(" " + f.nombre.toLowerCase() + " ") ||
        f.serie.test(texto)),
  );
  return posibles.length === 1 ? datos(posibles[0]) : null;
}
