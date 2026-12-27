import { cargarSWU, versionesSWU } from "./swu.mjs?v=23";
import { desdeReferencia } from "./mercado.mjs?v=31";
import { nombreVersion } from "./versiones.mjs?v=31";

const acabados = new Map([
  ["Normal", "Standard"],
  ["Normal foil", "Standard Foil"],
  ["Hiperespacio", "Hyperspace"],
  ["Hiperespacio foil", "Hyperspace Foil"],
]);

export function rotuloVariante(f) {
  if (f.grupo) {
    const numero = f.codigo.slice(f.set.length).trim();
    return (acabados.get(f.version) || f.version) + " · N.º " + numero;
  }
  const p = { tipo: "carta", variante: f.normal ? "normal" : "especial" };
  return nombreVersion({ p, f }) + " · " + f.codigo;
}

// Las reimpresiones pueden compartir título con cartas de otra ficha.
export async function variantesDe(f, consulta, indice) {
  const grupo = f?.grupo || consulta?.grupoSWU;
  if (grupo) return versionesSWU({ grupo }, indice || (await cargarSWU()));
  if (f?.juego && f.ref) return desdeReferencia(f.ref, true);
  if (consulta?.codigoOP && consulta.versiones) return consulta.versiones();
  return [];
}

export function datosVariante(f, previa) {
  const autor = (f.firma || "").slice(0, 100);
  const actualizarFirma =
    !previa.firmada &&
    (!previa.rolFirma || previa.rolFirma === "ilustrador") &&
    (!previa.firma || previa.firma === previa.autor);
  return {
    obra: ((f.juego || "Star Wars") + " · " + f.coleccion).slice(0, 100),
    variante: f.normal ? "normal" : "especial",
    autor,
    ...(actualizarFirma ? { firma: autor } : {}),
  };
}
