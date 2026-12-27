import {
  buscarCodigo,
  buscarLibros,
  buscarLocal,
  porCodigoComic,
  normalizarCodigo,
  tipoCodigo,
} from "./codigos.mjs?v=39";

const $ = (id) => document.getElementById(id);
const crear = (tag, txt) => {
  const e = document.createElement(tag);
  e.textContent = txt;
  return e;
};
function boton(txt, fn) {
  const b = crear("button", txt);
  b.type = "button";
  b.onclick = fn;
  return b;
}
export function datosComic(f) {
  return f
    ? {
        codigo: f.codigo || "",
        cubierta: f.cubierta || "",
        google: f.google || "",
        libro: f.libro || "",
        editorial: f.editorial || "",
        fecha: f.fecha || "",
        paginas: f.paginas || "",
        formato: f.formato || "",
        fuente: f.fuente || "",
        creditos: Array.isArray(f.creditos)
          ? f.creditos.filter(
              (c) =>
                Array.isArray(c) &&
                c.length === 2 &&
                c.every((t) => typeof t === "string"),
            )
          : [],
      }
    : null;
}
export function claveComic(f) {
  if (f.codigo) return "codigo:" + f.codigo;
  if (f.libro) return "libro:" + f.libro;
  if (f.google) return "google:" + f.google;
  return JSON.stringify([
    f.titulo.trim(),
    f.editorial || "",
    f.fecha || "",
    f.formato || "",
  ]);
}
export function imagenComic(f) {
  const local = porCodigoComic(f?.codigo);
  if (local?.portada) return local.portada;
  if (local?.editorial === "Marvel")
    return (
      "https://images.penguinrandomhouse.com/cover/700jpg/" +
      local.codigo.replace(/^0/, "")
    );
  if (/^\d{1,12}$/.test(f?.cubierta))
    return (
      "https://covers.openlibrary.org/b/id/" +
      f.cubierta +
      "-M.jpg?default=false"
    );
  if (/^[A-Za-z0-9_-]{5,32}$/.test(f?.google || ""))
    return (
      "https://books.google.com/books/content?id=" +
      f.google +
      "&printsec=frontcover&img=1&zoom=1"
    );
  return "";
}
export function portadaComic(f) {
  const src = imagenComic(f);
  if (!src) return null;
  const img = new Image();
  img.alt = "";
  img.loading = "lazy";
  img.referrerPolicy = "no-referrer";
  img.onerror = () => img.remove();
  img.src = src;
  return img;
}
function referencia(codigo) {
  if (!codigo) return "";
  if (/^97[89]/.test(codigo)) return "ISBN " + codigo;
  const prefijo = codigo.startsWith("0")
    ? "UPC " + codigo.slice(1, 13)
    : "EAN " + codigo.slice(0, 13);
  return [prefijo, codigo.slice(13)].filter(Boolean).join(" + ");
}
export function crearComics(elegir) {
  const firma = $("pieza").elements.firma,
    titulo = $("pieza").elements.titulo;
  const panel = $("buscarComic"),
    texto = $("textoComic"),
    mensaje = $("mensajeComic"),
    lista = $("resultadosComic");
  let actual, peticion;
  function cancelar() {
    peticion?.abort();
    peticion = null;
  }
  function cerrar() {
    cancelar();
    panel.open = false;
    texto.value = "";
    lista.replaceChildren();
    mensaje.textContent = "";
  }
  function marcar() {
    for (const b of $("creditosComic").children)
      b.setAttribute(
        "aria-pressed",
        String(firma.value.trim() === b.dataset.nombre),
      );
  }
  firma.addEventListener("input", marcar);
  function pintar() {
    const datos = actual || {};
    const {
      editorial,
      codigo,
      fecha,
      paginas,
      formato,
      fuente,
      creditos = [],
    } = datos;
    const ref = porCodigoComic(codigo);
    $("editorialComic").textContent = editorial || "Ficha del cómic";
    $("detalleComic").textContent = [
      formato,
      fecha,
      paginas && paginas + " págs.",
      referencia(codigo),
      !ref && fuente,
    ]
      .filter(Boolean)
      .join(" · ");
    const url =
      ref?.url ||
      (/^OL\d+M$/.test(datos.libro) &&
        "https://openlibrary.org/books/" + datos.libro);
    $("origenComic").hidden = !url;
    if (url) $("origenComic").href = url;
    $("vistaComic")?.remove();
    const portada = portadaComic(datos);
    if (portada) {
      portada.id = "vistaComic";
      portada.alt = "Portada del catálogo";
      $("foto").after(portada);
    }
    $("desvincularComic").hidden = !actual;
    $("equipoComic").hidden = !creditos.length;
    $("creditosComic").replaceChildren();
    $("quitarCreditos").replaceChildren();
    for (const [i, [nombre, rol]] of creditos.entries()) {
      const b = boton("", () => {
        firma.value = firma.value === nombre ? "" : nombre;
        firma.dispatchEvent(new Event("input"));
      });
      b.dataset.nombre = nombre;
      const t = crear("span", nombre);
      t.append(crear("small", rol));
      b.append(t);
      $("creditosComic").append(b);
      $("quitarCreditos").append(
        boton("−  " + nombre + " · " + rol, () => {
          actual.creditos.splice(i, 1);
          pintar();
        }),
      );
    }
    marcar();
  }
  function cargar(f) {
    cerrar();
    actual = datosComic(f);
    $("editorComic").value = actual?.editorial || "";
    $("codigoComic").value = actual?.codigo || "";
    $("codigoComic").setCustomValidity("");
    $("editarComic").open = false;
    $("nuevoCredito").value = "";
    pintar();
  }
  function editar() {
    actual ??= { creditos: [] };
    actual.editorial = $("editorComic").value.trim();
    const c = $("codigoComic");
    const codigo = normalizarCodigo(c.value, "comic");
    c.setCustomValidity(
      !c.value.trim() || tipoCodigo(codigo) === "comic"
        ? ""
        : "Revisa las cifras del código.",
    );
    if (codigo !== actual.codigo) {
      actual.codigo = codigo;
      actual.google = actual.libro = actual.cubierta = "";
      actual.fecha = actual.paginas = actual.formato = actual.fuente = "";
    }
    pintar();
  }
  $("editorComic").oninput = $("codigoComic").oninput = editar;
  $("desvincularComic").onclick = () => cargar(null);
  $("anadirCredito").onclick = () => {
    const n = $("nuevoCredito"),
      nombre = n.value.trim(),
      rol = $("funcionCredito").value;
    if (!nombre) {
      n.focus();
      return;
    }
    editar();
    if (
      actual.creditos.length < 32 &&
      !actual.creditos.some(([x, r]) => x === nombre && r === rol)
    )
      actual.creditos.push([nombre, rol]);
    n.value = "";
    pintar();
  };
  function resultados(opciones, aviso) {
    lista.replaceChildren();
    mensaje.textContent = aviso;
    for (const f of opciones) {
      const b = boton("", () => {
        if (!$("guardar").disabled) elegir(f);
      });
      const img = portadaComic(f);
      if (img) b.append(img);
      const ficha = crear("span", f.titulo);
      ficha.append(
        crear(
          "small",
          [f.editorial, f.formato, f.fecha, referencia(f.codigo)]
            .filter(Boolean)
            .join(" · ") || f.fuente,
        ),
      );
      b.append(ficha);
      lista.append(b);
    }
  }
  function ofrecer(opciones, q, aviso) {
    cerrar();
    panel.open = true;
    texto.value = q;
    resultados(opciones, aviso || "Compara la edición y elige tu ejemplar.");
    panel.scrollIntoView({ block: "nearest" });
  }
  function grapa(r) {
    const conservar = actual?.codigo || actual?.creditos?.length;
    if (!conservar) cargar(r);
    ofrecer(
      r.opciones || [],
      r.codigo,
      r.opciones?.length
        ? "El UPC se comparte entre números. Comprueba las cinco cifras de la derecha o elige tu edición."
        : (conservar
            ? "Se conserva la ficha actual. "
            : "Código añadido a la ficha. ") +
            "Sin coincidencia exacta. Busca por título o añade la portada.",
    );
    texto.select();
  }
  function locales() {
    cancelar();
    const q = texto.value.trim();
    const encontrados = q.length >= 2 ? buscarLocal(q) : [];
    resultados(encontrados, encontrados.length ? "Elige tu edición." : "");
  }
  async function buscar(red) {
    const q = texto.value.trim();
    if (q.length < 2) {
      mensaje.textContent = "Escribe el título o el código.";
      return;
    }
    locales();
    const id = normalizarCodigo(q, "comic");
    if (!id && /^[\d\s-]{9,}$/.test(q)) {
      mensaje.textContent = "Revisa el código y su última cifra.";
      return;
    }
    if (!id && !red && lista.childElementCount) return;
    if (!id && !red) {
      mensaje.textContent =
        "Sin coincidencias locales. Prueba «Buscar en internet».";
      return;
    }
    const control = (peticion = new AbortController());
    mensaje.textContent = "Buscando ediciones…";
    try {
      if (id) {
        const f = await buscarCodigo(id, "comic", control.signal);
        if (peticion !== control) return;
        if (!f && tipoCodigo(id) === "comic") {
          grapa({ codigo: id, opciones: [] });
          return;
        }
        if (f?.opciones) {
          grapa(f);
          return;
        }
        resultados(
          f ? [f] : [],
          f
            ? "Comprueba la edición."
            : "Código sin ficha. Prueba con el título.",
        );
      } else {
        const libros = await buscarLibros(q, control.signal);
        if (peticion !== control) return;
        const local = buscarLocal(q);
        const opciones = [
          ...local,
          ...libros.filter((f) => !local.some((x) => x.codigo === f.codigo)),
        ];
        resultados(
          opciones,
          opciones.length
            ? "Elige la editorial y el número que coinciden con tu ejemplar."
            : "Sin resultados. Prueba con menos palabras.",
        );
      }
    } catch {
      if (peticion === control)
        mensaje.textContent =
          "Catálogos sin conexión. Puedes completar la ficha a mano.";
    }
  }
  texto.oninput = locales;
  texto.onkeydown = (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      buscar(false);
    }
  };
  panel.ontoggle = () => {
    if (!panel.open) {
      cancelar();
      return;
    }
    if (
      !lista.childElementCount &&
      !texto.value &&
      titulo.value &&
      !titulo.value.startsWith("Pieza ·")
    ) {
      texto.value = titulo.value;
      locales();
    }
  };
  $("enviarComic").onclick = () => buscar(false);
  $("redComic").onclick = () => buscar(true);
  return { cargar, ofrecer, grapa, cerrar, datos: () => actual, marcar };
}
