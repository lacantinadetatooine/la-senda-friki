import { cargarSWU, versionesSWU } from "./swu.mjs?v=23";
import { normal } from "./coincidencias.mjs";
import { autor, juego, varianteCarta } from "./coleccion.mjs?v=30";
import { cargarArtistas } from "./artistas.mjs?v=23";
import { cargarMagic } from "./magic.mjs?v=36";
import { resolverFicha } from "./mercado.mjs?v=39";

const clave = (t) => normal(t).replaceAll(" ", "");
const indices = new WeakMap();
function nombresOP(datos) {
  if (!indices.has(datos)) {
    const indice = new Map();
    for (const [codigo, [titulo, artista]] of Object.entries(datos.op)) {
      const k = clave(titulo);
      if (!indice.has(k)) indice.set(k, []);
      indice.get(k).push({
        codigo,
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
    ["Magic", "One Piece", "Star Wars Unlimited"].includes(juego(p))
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
// El OCR puede devolver el nombre inglés del set y el catálogo, el español.
// Mantener las variantes de la misma ficha disponibles para la elección manual.
export function catalogoSWU(p, indice, sets) {
  const edicion = clave(p.obra?.split("·").slice(1).join("·"));
  const artista = clave(autor(p));
  const filas = versionesSWU({ titulo: p.titulo, sub: p.sub }, indice);
  if (!filas.length) return {};
  const versiones = async () => filas;
  const mismaCarta = filas.filter(
    (f) =>
      (!edicion ||
        [f.set, f.coleccion, sets?.[f.set]].some(
          (s) => clave(s) === edicion,
        )) &&
      (!p.sub || clave(p.sub) === clave(f.sub)),
  );
  let candidatas = mismaCarta.filter(
    (f) => f.normal === (varianteCarta(p) === "normal"),
  );
  const acreditadas = candidatas.filter(
    (f) => artista && clave(f.firma) === artista,
  );
  if (
    acreditadas.length ||
    p.autor?.trim() ||
    (artista && filas.some((f) => clave(f.firma) === artista))
  )
    candidatas = acreditadas;
  if (candidatas.length !== 1) {
    // Conocer la carta no basta para decidir qué variante tiene la persona.
    const grupos = new Set(mismaCarta.map((f) => f.grupo));
    return {
      versiones,
      grupoSWU: grupos.size === 1 ? mismaCarta[0].grupo : null,
    };
  }
  return { f: candidatas[0], versiones };
}

// Bandai identifica la ilustración con el sufijo _pN. Ese sufijo no
// equivale a una referencia de reventa ni determina por sí solo el acabado.
function imagenOP(codigo, datos) {
  if (
    !/^(?:(?:OP|ST|EB|PRB)\d{2}|P)-\d{3}(?:_p\d+)?$/.test(codigo) ||
    !datos.op[codigo]
  )
    return null;
  const [titulo, firma] = datos.op[codigo];
  return {
    titulo,
    firma,
    codigo,
    juego: "One Piece",
    foto:
      "https://en.onepiece-cardgame.com/images/cardlist/card/" +
      codigo +
      ".png",
  };
}

async function arteGuardado(p, datos, ids, identificar) {
  const candidatos = (nombresOP(datos).get(clave(p.titulo)) || []).filter((f) =>
    ids.includes(f.id),
  );
  if (candidatos.length === 1 && varianteCarta(p) === "normal")
    return candidatos[0].codigo;
  const artista = clave(autor(p));
  const acreditadas = candidatos.filter(
    (f) => artista && clave(f.autor) === artista,
  );
  if (acreditadas.length === 1) return acreditadas[0].codigo;
  // En fotos antiguas, comprobar también las artes alternativas del mismo número.
  const codigos = candidatos.map((f) => f.codigo);
  if (codigos.length > 1 && identificar) {
    const arte = await identificar(codigos);
    if (codigos.includes(arte)) return arte;
  }
  return "";
}

export async function cotizarFoto(p, identificar) {
  if (juego(p) === "Star Wars Unlimited") {
    const [indice, artistas] = await Promise.all([
      cargarSWU(),
      cargarArtistas(),
    ]);
    if (!indice) throw Error("Catálogo no disponible");
    return catalogoSWU(p, indice, artistas?.sets);
  }
  const op = juego(p) === "One Piece";
  const datos = await (op ? cargarArtistas() : cargarMagic());
  if (!datos) throw Error("Catálogo no disponible");
  let codigo =
    op && datos.op[p.codigo] && clave(datos.op[p.codigo][0]) === clave(p.titulo)
      ? p.codigo
      : "";
  let ids = codigo ? [codigo.split("_")[0]] : referencias(p, datos);
  if (!ids.length) return {};
  if (op && !codigo) {
    codigo = await arteGuardado(p, datos, ids, identificar);
    if (codigo) ids = [codigo.split("_")[0]];
  }
  if (!op && p.codigo) {
    const ref = p.codigo.toLowerCase().replace(" ", "/");
    if (ids.includes(ref)) ids = [ref];
  }
  const imagen = codigo ? imagenOP(codigo, datos) : null;
  const consultar = (id) => resolverFicha({ juego: op ? "op" : "mtg", id });
  // Evitar consultas masivas para nombres comunes. Las alternativas solo
  // se descargan cuando la persona abre el selector de versiones.
  const versiones =
    ids.length <= 12
      ? async () => (await Promise.all(ids.map(consultar))).flat()
      : null;
  if (varianteCarta(p) === "especial" || codigo.includes("_"))
    return {
      versiones,
      imagen,
      codigoOP: op && ids.length === 1 ? ids[0] : null,
    };
  let id = ids[0];
  if (op && ids.length > 1) {
    const posibles =
      ids.length <= 4
        ? await Promise.all(
            ids.map(async (k) => basicaOP(await consultar(k), k)),
          )
        : [];
    return { versiones, posibles: posibles.filter((f) => f?.precio) };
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
  const filas = await consultar(id).catch((error) => {
    if (imagen) return [];
    throw error;
  });
  const f = op ? basicaOP(filas, id) : filas.find((f) => f.normal);
  // Una estimación del precio básico no basta para cambiar la ilustración.
  const artista = clave(autor(p));
  const soloPrecio = op
    ? !imagen && !!artista && clave(datos.op[id]?.[1]) !== artista
    : ids.length > 1 || (!!artista && clave(f?.firma) !== artista);
  if (op && !f)
    return {
      versiones,
      codigoOP: id,
      imagen: imagen || (!soloPrecio && imagenOP(id, datos)),
    };
  return { f, versiones, soloPrecio };
}
