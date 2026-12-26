import { normal } from "./coincidencias.mjs";
import { autor, juego, varianteCarta } from "./coleccion.mjs?v=26";
import { cargarArtistas } from "./artistas.mjs?v=23";
import { cargarMagic } from "./magic.mjs?v=23";
import { resolverFicha } from "./mercado.mjs?v=27";

const clave = (t) => normal(t).replaceAll(" ", "");
const indices = new WeakMap();
function nombresOP(datos) {
  if (!indices.has(datos)) {
    const indice = new Map();
    for (const [codigo, [titulo, artista]] of Object.entries(datos.op)) {
      const k = clave(titulo);
      if (!indice.has(k)) indice.set(k, []);
      indice.get(k).push({
        set: codigo.split("-")[0],
        id: codigo.split("_")[0],
        autor: artista,
        alternativa: codigo.includes("_"),
      });
    }
    indices.set(datos, indice);
  }
  return indices.get(datos);
}
export function admitePrecio(p) {
  return (
    p.tipo === "carta" &&
    !p.mercado &&
    !p.swu &&
    !!clave(p.titulo) &&
    ["Magic", "One Piece"].includes(juego(p))
  );
}

// Buscar solo en los índices locales. Al mercado solo se envía el código público.
export function referencias(p, datos) {
  const op = juego(p) === "One Piece";
  const titulo = clave(p.titulo);
  const set = clave(p.obra?.split("·").slice(1).join("·"));
  const artista = clave(autor(p));
  const filas = op
    ? nombresOP(datos).get(titulo)
    : datos.nombres.get(titulo.replaceAll("0", "o"));
  let candidatas = (filas || []).filter(
    (f) =>
      !set ||
      [f.set, datos.sets[f.set], f.set + " " + datos.sets[f.set]].some(
        (s) => clave(s) === set,
      ),
  );
  // En las piezas antiguas la firma solicitada puede no ser el ilustrador.
  const acreditadas =
    artista && candidatas.filter((f) => clave(f.autor) === artista);
  if (acreditadas?.length) candidatas = acreditadas;
  if (
    op &&
    varianteCarta(p) === "normal" &&
    candidatas.some((f) => !f.alternativa)
  )
    candidatas = candidatas.filter((f) => !f.alternativa);
  return [
    ...new Set(
      candidatas.map((f) => (op ? f.id : f.set.toLowerCase() + "/" + f.n)),
    ),
  ];
}
export function basicaOP(filas, id) {
  const codigo = id.split("-")[0];
  const base = filas.filter(
    (f) =>
      f.normal &&
      f.coleccion
        .split(":")[0]
        .replace(/([A-Z]+)-(\d+)/g, "$1$2")
        .split("-")
        .includes(codigo),
  );
  const normales = base.filter((f) => f.version === "Normal");
  const opciones = normales.length ? normales : base;
  // Algunas tiradas solo existen en foil, incluso con el arte original.
  return opciones.length === 1 ? opciones[0] : null;
}
export async function cotizarFoto(p, identificar) {
  const op = juego(p) === "One Piece";
  const datos = await (op ? cargarArtistas() : cargarMagic());
  if (!datos) throw Error("Catálogo no disponible");
  const ids = referencias(p, datos);
  if (!ids.length) return {};
  const consultar = (id) => resolverFicha({ juego: op ? "op" : "mtg", id });
  // Evitar consultas masivas para nombres comunes. Las alternativas solo
  // se descargan cuando la persona abre el selector de versiones.
  const versiones =
    ids.length <= 12
      ? async () => (await Promise.all(ids.map(consultar))).flat()
      : null;
  if (varianteCarta(p) === "especial") return { versiones };
  let id = ids[0];
  if (op && ids.length > 1) {
    const codigo = await identificar?.(ids);
    if (!ids.includes(codigo)) {
      // Si la foto no resuelve la duda, mostrar cada precio con su código.
      const posibles =
        ids.length <= 4
          ? await Promise.all(
              ids.map(async (k) => basicaOP(await consultar(k), k)),
            )
          : [];
      return {
        versiones,
        posibles: posibles.filter((f) => f?.precio),
      };
    }
    id = codigo;
  } else if (ids.length > 1) {
    if (
      !ids.every(
        (k) => k.split("/")[0] === id.split("/")[0] && /\/\d+$/.test(k),
      )
    )
      return { versiones };
    // En una misma expansión, el arte básico precede a las variantes.
    id = ids.sort(
      (a, b) => Number(a.split("/")[1]) - Number(b.split("/")[1]),
    )[0];
  }
  const filas = await consultar(id);
  const f = op ? basicaOP(filas, id) : filas.find((f) => f.normal);
  return { f, versiones };
}
