import { normal } from "./coincidencias.mjs";
import { cargarSWU } from "./swu.mjs?v=42";
import { cargarArtistas } from "./artistas.mjs?v=23";
import { cargarMagic, buscarMagic } from "./magic.mjs?v=36";
import { cargarPrecios, opcionesOP, resolverFicha } from "./mercado.mjs?v=42";
import { buscarLocal, buscarLibros, porCodigoComic, esExclusiva } from "./codigos.mjs?v=45";
import { esNovela, portadaAlternativa } from "./biblioteca.mjs?v=42";
import { imagenComic, claveComic, respaldoComic } from "./comics.mjs?v=45";

const indices = new Map();
function cargar(nombre) {
  if (!indices.has(nombre))
    indices.set(
      nombre,
      fetch(new URL("./" + nombre + ".json?v=39", import.meta.url), {
        signal: AbortSignal.timeout(15000),
      })
        .then((r) => {
          if (!r.ok) throw Error();
          return r.json();
        })
        .catch(() => {
          indices.delete(nombre);
          return null;
        }),
    );
  return indices.get(nombre);
}

export function figura(ref, datos) {
  const [nombre, archivo, slug, obra, numero] = datos;
  return {
    ref,
    titulo: nombre + (numero ? " · #" + numero : ""),
    obra,
    codigo: "Ref. " + ref,
    foto:
      "https://funko.com/dw/image/v2/BGTS_PRD/on/demandware.static/-/Sites-funko-master-catalog/default/" +
      archivo +
      "?sw=500&sh=500",
    enlace: "https://funko.com/" + slug + "/" + ref + ".html",
  };
}
export async function leerFigura(ref) {
  const datos = (await cargar("figuras"))?.[ref];
  return datos ? figura(ref, datos) : null;
}

export function coincidencia(texto) {
  const q = normal(texto),
    partes = q.split(" "),
    compacto = partes.join("");
  return (...campos) => {
    if (!compacto) return 0;
    let puntos = 0;
    for (const valor of campos) {
      if (!valor) continue;
      const t = normal(valor),
        n = t.replaceAll(" ", "");
      if (n === compacto) return 4;
      if (n.startsWith(compacto)) puntos = Math.max(puntos, 3);
      else if (n.includes(compacto)) puntos = Math.max(puntos, 2);
      else if (
        partes.length > 1 &&
        partes.every((p) =>
          p.length === 1 ? t.split(" ").includes(p) : t.includes(p),
        )
      )
        puntos = Math.max(puntos, 1);
    }
    return puntos;
  };
}
async function funkos(q) {
  const [fotos, nombres] = await Promise.all([
    cargar("figuras"),
    cargar("funko"),
  ]);
  if (!fotos && !nombres) throw Error();
  const buscar = coincidencia(q),
    filas = [];
  for (const [ref, datos] of Object.entries(fotos || {})) {
    const [nombre, , , obra, numero] = datos;
    const orden = buscar(
      nombre.replace(/^Pop! /, ""),
      numero,
      ref,
      nombres?.[ref],
      obra + " " + nombre,
    );
    if (orden) filas.push({ ...figura(ref, datos), orden: orden + 4 });
  }
  for (const [ref, titulo] of Object.entries(nombres || {})) {
    if (fotos?.[ref]) continue;
    const orden = buscar(titulo, ref);
    if (orden) filas.push({ titulo, ref, orden, codigo: "Ref. " + ref });
  }
  return filas.sort((a, b) => b.orden - a.orden);
}

export function cartas(q, { sw, op, precios, magic, pk }) {
  const buscar = coincidencia(q),
    lista = [];
  for (const f of sw?.porId.values() || []) {
    const orden = buscar(f.titulo, f.codigo, f.sub);
    if (orden) lista.push({ ...f, orden, filtro: "Star Wars Unlimited" });
  }
  if (precios && op)
    for (const [id, productos] of Object.entries(precios.op)) {
      const orden = buscar(id, op.op[id]?.[0], productos[0]?.[1]);
      if (orden)
        for (const f of opcionesOP(precios, id, op))
          lista.push({ ...f, orden, filtro: f.juego });
    }
  const exactas = buscarMagic(q, magic);
  function mtg(f, orden, idioma) {
    const [set, n] = f.codigo.toLowerCase().split(" ");
    const id = set + "/" + n + (idioma ? "/es" : "");
    if (!/^[a-z0-9]{2,8}\/\d+[a-z]?(?:\/es)?$/.test(id)) return;
    lista.push({
      ...f,
      orden,
      filtro: "Magic",
      consulta: { juego: "mtg", id },
    });
  }
  if (exactas.length && /\d/.test(q)) for (const f of exactas) mtg(f, 4, false);
  else if (magic)
    for (const filas of magic.codigos.values()) {
      for (const f of filas) {
        const en = buscar(f.en),
          es = buscar(f.es);
        if (!en && !es) continue;
        mtg(
          {
            titulo: es > en ? f.es : f.en,
            codigo: f.set + " " + f.n,
            coleccion: magic.sets[f.set],
            firma: f.autor,
            obra: "Magic: The Gathering",
          },
          Math.max(en, es),
          es > en,
        );
      }
    }
  for (const [id, titulo, ruta] of pk || []) {
    const orden = buscar(titulo, id);
    if (orden)
      lista.push({
        orden,
        titulo,
        codigo: id,
        filtro: "Pokémon",
        foto: "https://assets.tcgdex.net/en/" + ruta + "/high.webp",
        consulta: { juego: "pkm", id },
      });
  }
  return lista.sort((a, b) => b.orden - a.orden);
}

async function buscarCartas(q) {
  const [sw, op, precios, magic, pk] = await Promise.all([
    cargarSWU(),
    cargarArtistas(),
    cargarPrecios(),
    cargarMagic(),
    cargar("pokemon"),
  ]);
  if (!sw && !op && !magic && !pk) throw Error();
  return cartas(q, { sw, op, precios, magic, pk });
}
function ediciones(q, externas = [], libro = false) {
  const local = porCodigoComic(q);
  const mapa = new Map();
  const catalogo = local ? [local] : buscarLocal(q);
  const coincidencias = libro && !local ? catalogo.filter(f => esNovela(f)) : catalogo;
  for (const f of [...coincidencias, ...externas]) {
    const id = claveComic(f);
    if (!mapa.has(id))
      mapa.set(id, {
        ...f,
        foto: imagenComic(f),
        filtro: f.editorial || "Sin editorial",
      });
  }
  return [...mapa.values()].sort((a, b) => Number(!!b.foto) - Number(!!a.foto));
}
async function ficha(f) {
  if (!f.consulta) return f;
  let opciones = await resolverFicha(f.consulta).catch(() => []);
  if (!opciones.length && f.consulta.id.endsWith("/es"))
    opciones = await resolverFicha({
      juego: "mtg",
      id: f.consulta.id.slice(0, -3),
    }).catch(() => []);
  const elegida = opciones.find((v) => v.normal) || opciones[0];
  if (!elegida) throw Error();
  return { ...elegida, titulo: f.titulo };
}

const $ = (id) => document.getElementById(id);
function el(tag, texto, clase) {
  const e = document.createElement(tag);
  e.textContent = texto || "";
  if (clase) e.className = clase;
  return e;
}
export function crearGaleria({
  usar,
  tengo,
  respaldo,
  guardarComics,
  permiteLote,
}) {
  const ventana = $("galeria"),
    lista = $("mosaico"),
    estado = $("estadoGaleria"),
    filtro = $("filtroGaleria"),
    texto = $("consultaGaleria"),
    red = $("redGaleria"),
    mas = $("masGaleria");
  let libro = false, tipo,
    control,
    filas,
    visibles,
    posicion,
    revision = 0;
  const seleccion = new Map(),
    botones = new Map();
  const modo = $("variosComics"),
    todos = $("marcarComics"),
    revisar = $("revisarComics"),
    guardar = $("guardarComics");
  let varios = false,
    revisionLote = false;
  function actualizarLote() {
    modo.setAttribute("aria-pressed", String(varios));
    modo.textContent = varios
      ? seleccion.size
        ? "Cancelar selección"
        : "Elegir solo uno"
      : "Seleccionar varios";
    $("pieComics").hidden = !varios;
    todos.hidden = true;
    if (!varios) return;
    const n = seleccion.size;
    guardar.disabled = !n;
    revisar.disabled = !n && !revisionLote;
    revisar.textContent = revisionLote
      ? "Volver a resultados"
      : "Ver selección";
    const unidad = libro ? "libro" : "cómic";
    guardar.textContent = "Añadir " + (n ? n + " " : "") + unidad + (n === 1 ? "" : "s");
    $("avisoLote").textContent = n
      ? "Se guardarán sin firma y sin evento."
      : "Marca una o varias portadas para añadirlas.";
    const libres = visibles.filter((f) => !tengo(f));
    const faltan = libres.filter((f) => !seleccion.has(claveComic(f)));
    todos.hidden = revisionLote || !libres.length;
    todos.textContent = faltan.length
      ? "Marcar todos (" + libres.length + ")"
      : "Desmarcar (" + libres.length + ")";
    for (const [boton, id] of botones)
      boton.setAttribute("aria-pressed", String(seleccion.has(id)));
  }
  modo.onclick = () => {
    varios = !varios;
    revisionLote = false;
    if (!varios) seleccion.clear();
    if (filas.length) pintar();
    else actualizarLote();
  };
  todos.onclick = () => {
    const libres = visibles.filter((f) => !tengo(f));
    const quitar = libres.every((f) => seleccion.has(claveComic(f)));
    for (const f of libres) {
      if (quitar) seleccion.delete(claveComic(f));
      else seleccion.set(claveComic(f), f);
    }
    actualizarLote();
  };
  revisar.onclick = () => {
    revisionLote = !revisionLote;
    pintar();
  };
  guardar.onclick = () => guardarComics([...seleccion.values()]);
  function parar() {
    revision++;
    control?.abort();
    lista.replaceChildren();
    filas = visibles = [];
    botones.clear();
    revisionLote = false;
    todos.hidden = true;
    if (varios) actualizarLote();
    filtro.replaceChildren();
    mas.hidden = red.hidden = filtro.hidden = true;
  }
  ventana.addEventListener("close", () => {
    if (!ventana.open) {
      parar();
      seleccion.clear();
    }
  });
  function imagen(f, contenedor) {
    const hueco = el("span", "Sin imagen", "sinMiniatura");
    contenedor.replaceChildren(hueco);
    if (!f.foto) return;
    const img = new Image();
    img.alt = "";
    img.loading = "lazy";
    img.referrerPolicy = "no-referrer";
    img.onerror = () => img.replaceWith(hueco);
    if (tipo === "comic") respaldoComic(img, f);
    img.classList.toggle("base-swu", !!f.base);
    img.src = f.foto;
    if (tipo !== "comic") respaldo(img);
    contenedor.replaceChildren(img);
  }
  function agregar(f) {
    const turno = revision;
    const boton = el("button"),
      mini = el("span", "", "miniGaleria");
    boton.type = "button";
    const rotulo =
      f.filtro === "One Piece"
        ? [f.normal ? "Básica" : "Especial", f.version]
            .filter(Boolean)
            .join(" · ")
        : f.version;
    const etiqueta = el(
      "b",
      [tipo === "comic" ? null : f.filtro, rotulo || f.editorial || f.obra]
        .filter(Boolean)
        .join(" · ") || "Funko",
    );
    const detalle = el(
      "small",
      [f.codigo, f.coleccion, f.fecha, f.formato].filter(Boolean).join(" · "),
    );
    if (tipo === "comic" && esExclusiva(f))
      etiqueta.append(" · Exclusiva");
    else if (tipo === "comic" && portadaAlternativa(f.titulo))
      etiqueta.append(" · Portada alternativa");
    boton.append(mini, etiqueta, el("strong", f.titulo), detalle);
    if (f.sub && f.sub !== f.titulo)
      boton.append(
        el(
          "small",
          f.sub.startsWith(f.titulo)
            ? f.sub.slice(f.titulo.length).trim()
            : f.sub,
        ),
      );
    if (tipo === "comic" && f.creditos?.length) {
      const q = normal(texto.value);
      const nombres = [...new Set(f.creditos.map(([n]) => n))];
      // Cuando se busca por artista, que se vea incluso en un equipo grande.
      nombres.sort((a, b) => Number(normal(b).includes(q)) - Number(normal(a).includes(q)));
      boton.append(el("small", nombres.slice(0, 3).join(" · ") +
        (nombres.length > 3 ? " +" + (nombres.length - 3) : "")));
    }
    if (f.firma) boton.append(el("small", f.firma));
    function marcar(v) {
      if (tengo(v)) mini.append(el("span", "En tu colección", "avisoGuardada"));
    }
    let datos = f;
    imagen(f, mini);
    marcar(f);
    if (varios) {
      const id = claveComic(f);
      if (tengo(f)) boton.disabled = true;
      else {
        botones.set(boton, id);
        boton.setAttribute("aria-pressed", String(seleccion.has(id)));
        boton.onclick = () => {
          if (seleccion.has(id)) seleccion.delete(id);
          else seleccion.set(id, f);
          if (revisionLote) {
            if (!seleccion.size) revisionLote = false;
            pintar();
          } else actualizarLote();
        };
      }
      lista.append(boton);
      return;
    }
    if (f.consulta?.juego === "mtg") {
      boton.disabled = true;
      mini.textContent = "Cargando…";
      ficha(f)
        .then((v) => {
          if (!boton.isConnected || turno !== revision) return;
          datos = v;
          imagen(v, mini);
          marcar(v);
          etiqueta.textContent = "Magic · " + v.version;
        })
        .catch(() => {
          mini.textContent = "Sin imagen · Usar ficha local";
        })
        .finally(() => {
          boton.disabled = false;
        });
    }
    boton.onclick = async () => {
      if (turno !== revision || !ventana.open) return;
      if (datos.consulta?.juego === "pkm") {
        estado.textContent = "Consultando la edición de Pokémon…";
        lista.inert = true;
        try {
          datos = await ficha(f);
        } catch {
          if (turno === revision)
            estado.textContent =
              "No se ha podido cargar esa edición. Toca la carta para reintentar.";
          return;
        } finally {
          if (turno === revision) lista.inert = false;
        }
      }
      if (turno !== revision || !ventana.open) return;
      ventana.close();
      usar(tipo, datos);
    };
    lista.append(boton);
  }
  function pagina() {
    for (const f of visibles.slice(posicion, posicion + 8)) agregar(f);
    posicion = lista.childElementCount;
    mas.hidden = posicion >= visibles.length;
    mas.textContent = "Ver más (" + (visibles.length - posicion) + ")";
  }
  function pintar() {
    revision++;
    lista.inert = false;
    lista.replaceChildren();
    botones.clear();
    posicion = 0;
    visibles = revisionLote
      ? [...seleccion.values()]
      : filtro.value
        ? filas.filter((f) => f.filtro === filtro.value)
        : filas;
    estado.textContent = visibles.length
      ? visibles.length +
        (visibles.length === 1 ? " resultado" : " resultados") +
        (revisionLote
          ? " · Toca una portada para quitarla."
          : varios
            ? (libro ? " · Marca los libros que tienes." : " · Marca los cómics que tienes.")
            : " · Toca una imagen para elegir.")
      : libro ? "Sin resultados. Prueba con menos palabras o pulsa Buscar en internet." : "Sin resultados. Prueba con menos palabras.";
    pagina();
    actualizarLote();
    ventana.scrollTop = 0;
  }
  filtro.onchange = () => {
    revisionLote = false;
    pintar();
  };
  mas.onclick = pagina;
  async function buscar(internet = false) {
    const q = texto.value.trim();
    parar();
    if (normal(q).length < 2) {
      estado.textContent = "Escribe al menos dos caracteres.";
      return;
    }
    control = new AbortController();
    const turno = revision;
    estado.textContent = "Buscando " + q + "…";
    try {
      const resultados =
        tipo === "comic"
          ? ediciones(q, internet ? await buscarLibros(q, control.signal, libro) : [], libro)
          : tipo === "funko"
            ? await funkos(q)
            : await buscarCartas(q);
      if (turno !== revision || !ventana.open) return;
      filas = resultados;
      const juegos = [...new Set(filas.map((f) => f.filtro).filter(Boolean))];
      filtro.replaceChildren(
        new Option(
          tipo === "comic" ? "Todas las editoriales" : "Todos los juegos",
          "",
        ),
        ...juegos.map((j) => new Option(j, j)),
      );
      filtro.setAttribute(
        "aria-label",
        tipo === "comic" ? "Filtrar por editorial" : "Filtrar por juego",
      );
      filtro.hidden = juegos.length < 2;
      red.hidden = tipo !== "comic" || internet;
      pintar();
    } catch {
      if (turno !== revision) return;
      estado.textContent =
        "No se pudo consultar el catálogo. Vuelve a intentarlo.";
      red.hidden = tipo !== "comic";
    }
  }
  red.onclick = () => buscar(true);
  $("repetirGaleria").onsubmit = (e) => {
    e.preventDefault();
    buscar();
  };
  texto.oninput = () => {
    parar();
    estado.textContent = "Pulsa Buscar para ver los resultados.";
  };
  return (key, q) => {
    libro = key === "libro";
    tipo = libro ? "comic" : key;
    seleccion.clear();
    varios = tipo === "comic" && permiteLote();
    revisionLote = false;
    parar();
    actualizarLote();
    $("modoComics").hidden = tipo !== "comic" || !permiteLote();
    $("titGaleria").textContent = {
      comic: libro ? "Elige tus libros" : "Elige tu edición",
      carta: "Elige tu carta",
      funko: "Elige tu Funko",
    }[tipo];
    ventana.dataset.tipo = tipo;
    texto.value = q;
    ventana.showModal();
    ventana.scrollTop = 0;
    if (q) buscar();
    else {
      estado.textContent = "Escribe el nombre o el código de la pieza.";
      texto.focus();
    }
  };
}
