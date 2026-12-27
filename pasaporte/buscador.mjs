import { normal } from "./coincidencias.mjs";
import { autor, juego, varianteCarta } from "./coleccion.mjs?v=42";
import { resumen } from "./mercado.mjs?v=42";

const comparar = new Intl.Collator("es", { numeric: true, sensitivity: "base" })
  .compare;

// Conservar la puntuación solo como separador. «IC27-102» e «IC27102»
// encuentran la misma ficha, igual que «O'Neil» y «Oneil».
export function indiceCarta({ p, f }) {
  if (p.tipo !== "carta") return "";
  const campos = [
    p.titulo,
    p.obra,
    juego(p),
    autor(p),
    p.firma,
    p.firmaExtra,
    f?.titulo,
    f?.sub,
    f?.firma,
    f?.codigo,
    f?.coleccion,
  ];
  return campos
    .filter(Boolean)
    .map((campo) => normal(campo).replaceAll(" ", ""))
    .join(" ");
}

export function coincideCarta(indice, terminos) {
  return !!indice && terminos.every((t) => indice.includes(t));
}

function valorPortada({ p, f, dato }) {
  if (!f || f.normal !== (varianteCarta(p) === "normal")) return null;
  const precio = resumen(dato);
  if (!precio?.importe) return null;
  return { moneda: precio.moneda, centimos: Math.round(precio.importe * 100) };
}

// La posición corresponde a la impresión visible, incluso cuando otra
// versión de la misma carta se haya valorado primero.
export function ordenarPortadas(grupos, orden) {
  const porPrecio = orden === "precio-asc" || orden === "precio-desc";
  const inverso = orden === "precio-desc" || orden === "autor-za" ? -1 : 1;
  return Array.from(grupos, ([item]) => ({
    item,
    precio: porPrecio ? valorPortada(item) : null,
    artista: autor(item.p) || item.f?.firma || "",
  }))
    .sort((a, b) => {
      let diferencia;
      if (porPrecio) {
        const x = a.precio,
          y = b.precio;
        // Sin cambio fiable, separar USD de EUR. Sin precio siempre al final.
        if (!x || !y) diferencia = Number(!!y) - Number(!!x);
        else
          diferencia =
            comparar(x.moneda, y.moneda) || inverso * (x.centimos - y.centimos);
      } else {
        diferencia =
          Number(!!b.artista) - Number(!!a.artista) ||
          inverso * comparar(a.artista, b.artista);
      }
      return (
        diferencia ||
        comparar(a.item.p.titulo, b.item.p.titulo) ||
        a.item.orden - b.item.orden
      );
    })
    .map(({ item }) => item);
}
