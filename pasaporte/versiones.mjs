import { normal } from "./coincidencias.mjs";
import { juego, varianteCarta } from "./coleccion.mjs?v=42";
import { resumen } from "./mercado.mjs?v=42";

// No agrupar dos personajes homónimos si el catálogo distingue sus cartas.
export function familia({ p, f, consulta }) {
  if (p.tipo !== "carta") return p;
  if (f?.grupo || consulta?.grupoSWU)
    return "swu:" + (f?.grupo || consulta.grupoSWU);
  if (consulta?.codigoOP) return "op:" + consulta.codigoOP;
  if (f?.oraculo) return "mtg:" + f.oraculo;
  if (f?.juego === "One Piece" && f.codigo) return "op:" + f.codigo;
  const ref = p.mercado || f?.ref;
  if (ref?.startsWith("pkm:")) return ref.split(":").slice(0, 2).join(":");
  if (ref?.startsWith("mtg:")) return ref.split(":").slice(0, 3).join(":");
  if (p.swu || ref) return "ref:" + (p.swu || ref);
  const nombre = normal(p.titulo);
  if (!nombre || /sin identificar|^pieza \d/.test(nombre) || !p.obra?.trim())
    return p;
  return JSON.stringify([
    juego(p),
    normal(p.obra.split("·").slice(1).join(" ")),
    nombre,
  ]);
}
export function edicionDe({ p, f }) {
  return p.swu || p.mercado || f?.ref || varianteCarta(p);
}
export function nombreVersion({ p, f }) {
  if (!f || f.normal !== (varianteCarta(p) === "normal"))
    return varianteCarta(p) === "especial" ? "Especial" : "Normal";
  if (f.juego === "One Piece" && !f.normal) {
    const arte = f.sub?.match(/\s\(([^()]+)\)$/)?.[1];
    if (arte && !/^\d+$/.test(arte)) return arte;
    return "Especial · " + f.version;
  }
  return f.version;
}
function nivel(item) {
  if (varianteCarta(item.p) !== "especial") return 0;
  const v = normal(nombreVersion(item));
  if (/serialized|numerada/.test(v)) return 8;
  if (/showcase|manga/.test(v)) return 7;
  if (/prestige|prestigio/.test(v)) return 6;
  if (/(?:hyperspace|hiperespacio) foil/.test(v)) return 5;
  if (/hyperspace|hiperespacio|alternate|parallel|alt art|etched/.test(v)) return 4;
  if (/^(normal foil|foil|holofoil)$/.test(v)) return 1;
  return 3;
}
// El acabado tiene prioridad frente al precio. Un precio ausente no se
// sustituye por el de otra impresión.
export function compararVersiones(a, b) {
  const diferencia = nivel(b) - nivel(a);
  if (diferencia) return diferencia;
  const x = resumen(a.dato),
    y = resumen(b.dato);
  if (
    x?.importe &&
    y?.importe &&
    x.moneda === y.moneda &&
    x.importe !== y.importe
  )
    return y.importe - x.importe;
  return Number(!!y?.importe) - Number(!!x?.importe) || a.orden - b.orden;
}
export function recuento(filas) {
  const versiones = new Set(filas.map(edicionDe)).size;
  const copias = filas.length;
  const texto =
    versiones === 1
      ? copias + " copias"
      : versiones +
        " versiones" +
        (copias > versiones ? " · " + copias + " ejemplares" : "");
  return { versiones, copias, texto };
}
