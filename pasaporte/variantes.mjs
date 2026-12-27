import { rareza } from "./coleccion.mjs?v=30";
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

// Cada impresión tiene su propio crédito. Las firmas y la foto pertenecen
// exclusivamente al ejemplar que se ha abierto en el editor.
export function nuevasVariantes(seleccion, existentes, principal, precios) {
  const ocupadas = new Set(existentes);
  ocupadas.add(principal);
  const altas = [];
  for (const f of seleccion) {
    if (!f.ref || ocupadas.has(f.ref)) continue;
    ocupadas.add(f.ref);
    const datos = datosVariante(f, {});
    altas.push({
      tipo: "carta",
      titulo: f.titulo.slice(0, 100),
      ...datos,
      swu: f.juego ? null : f.ref,
      mercado: f.juego ? f.ref : null,
      rareza: rareza(f.rareza || precios?.swu?.[f.ref]?.[3]) || null,
      rolFirma: datos.firma ? "ilustrador" : null,
      firmada: false,
      evento: "",
    });
  }
  return altas;
}
