import { normal } from "./coincidencias.mjs";
import { esNovela } from "./biblioteca.mjs?v=42";
import {
  buscarCodigo,
  consultarCreditos,
  sugerenciasCredito,
  buscarLibros,
  buscarLocal,
  porCodigoComic,
  esExclusiva,
  porReferenciaComic,
  normalizarCodigo,
  tipoCodigo,
} from "./codigos.mjs?v=45";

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
function edicionLocal(f) {
  const local = porCodigoComic(f.codigo) || porReferenciaComic(f.referencia);
  return f.codigo && local?.codigo !== f.codigo ? null : local;
}

// Las antologías pueden superar los 32 créditos admitidos por pieza.
// Guardamos solo los nombres añadidos y las bajas explícitas. La lista
// pública se recupera por edición al abrir la colección.
export function paraGuardarComic(f) {
  const datos = datosComic(f);
  if (!datos) return null;
  const equipo = edicionLocal(datos)?.creditos;
  if (!equipo?.length || (equipo.length <= 32 && datos.creditos.length <= 32)) return datos;
  const delCatalogo = new Set(equipo.map(c => JSON.stringify(c)));
  const presentes = new Set(datos.creditos.map(([n]) => normal(n)));
  datos.omitidos = datos.creditosEditados
    ? equipo.map(([n]) => normal(n)).filter(n => !presentes.has(n))
    : [];
  datos.creditos = datos.creditos.filter(c => !delCatalogo.has(JSON.stringify(c)));
  return datos;
}

// Un EAN de serie sin suplemento no identifica una edición concreta.
export function completarEdicion(f) {
  if (!f || (f.creditosEditados && !Array.isArray(f.omitidos))) return f;
  const local = edicionLocal(f);
  if (!local?.creditos.length) return f;
  const creditos = [...(f.creditos || [])];
  const nombres = new Set(creditos.map(([n]) => normal(n)));
  const omitidos = new Set(Array.isArray(f.omitidos) ? f.omitidos : []);
  for (const [nombre, rol] of local.creditos) {
    const clave = normal(nombre);
    if (!nombres.has(clave) && !omitidos.has(clave)) {
      creditos.push([nombre, rol]);
      nombres.add(clave);
    }
  }
  return {
    ...f,
    creditos,
    fecha: f.fecha || local.fecha,
    paginas: f.paginas || local.paginas,
    formato: f.formato || local.formato,
  };
}
export function datosComic(f) {
  return f
    ? {
        ...(f.creditosEditados ? { creditosEditados: true } : {}),
        codigo: f.codigo || "",
        referencia: f.referencia || "",
        otrasFirmas: Array.isArray(f.otrasFirmas)
          ? f.otrasFirmas
              .filter((n) => typeof n === "string" && n && n.length <= 100)
              .slice(0, 31)
          : [],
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
  // Una edición guardada antes de incorporar su ISBN conserva la referencia.
  const codigo = f.codigo || porReferenciaComic(f.referencia)?.codigo;
  if (codigo) return "codigo:" + codigo;
  if (esExclusiva(f)) return "ref:" + f.referencia;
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
  const local = porCodigoComic(f?.codigo) || porReferenciaComic(f?.referencia);
  if (local?.portada) return local.portada;
  if (local?.referencia && /^97[89]\d{10}$/.test(f.codigo))
    return (
      "https://imagessl0.casadellibro.com/a/l/t7/" +
      f.codigo.slice(-2) +
      "/" +
      f.codigo +
      ".jpg"
    );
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
export function respaldoComic(img, f) {
  const alternativas = [];

  if (f.portada?.startsWith("https://i1.whakoom.com/large/"))
    alternativas.push(f.portada.replace("/large/", "/small/"));
  if (f.referencia === "x-sdcc26-maul") {
    img.classList.add("maul-malaga");
    alternativas.push("https://shopfanexpo.com/cdn/shop/files/large-8057834.jpg?v=1793655213");
  }
  if (f.portada?.includes("-thickbox_default/"))
    alternativas.push(
      f.portada.replace("-thickbox_default/", "-home_default/"),
    );
  if (/^97[89]\d{10}$/.test(f.codigo)) {
    alternativas.push(
      "https://imagessl0.casadellibro.com/a/l/t7/" +
        f.codigo.slice(-2) +
        "/" +
        f.codigo +
        ".jpg",
      "https://covers.openlibrary.org/b/isbn/" +
        f.codigo +
        "-M.jpg?default=false",
    );
  }
  if (f.portada?.includes("/d_295_510/"))
    alternativas.push(f.portada.replace("/d_295_510/", "/d_360_620/"));
  const fin = img.onerror;
  const vistos = new Set();
  img.onerror = () => {
    vistos.add(img.src);
    const siguiente = alternativas.find((url) => !vistos.has(url));
    if (!siguiente) return fin?.();
    if (img.classList.contains("maul-malaga")) {
      img.classList.remove("maul-malaga");
      img.alt = "Ilustración de referencia sin el sello de Málaga";
      img.onload = () => {
        const aviso = crear("span", "Ilustración sin sello");
        aviso.className = "notaCubierta";
        img.after(aviso);
      };
    }
    img.src = siguiente;
  };
}
export function portadaComic(f) {
  const src = imagenComic(f);
  if (!src) return null;
  const img = new Image();
  img.alt = "";
  img.loading = "lazy";
  img.referrerPolicy = "no-referrer";
  img.onerror = () => img.remove();
  respaldoComic(
    img,
    porCodigoComic(f.codigo) || porReferenciaComic(f.referencia) || f,
  );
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
export function crearComics(elegir, esLibro = () => false) {
  function localesDeSeccion(q) {
    const lista = buscarLocal(q);
    return esLibro() && !normalizarCodigo(q,"comic") ? lista.filter(f => esNovela(f)) : lista;
  }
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
  const firmada = $("pieza").elements.firmada;
  function marcar() {
    const principal = firma.value.trim();
    $("equipoComic").textContent = firmada.checked
      ? "Marca todas las firmas que ya tienes"
      : "Pulsa + para pedir una firma o marca las que ya tienes";
    if (!$("fichaComic").hidden)
      $("nombreFirma").textContent = firmada.checked
        ? "Firma principal"
        : "¿De quién quieres la firma?";
    for (const fila of $("creditosComic").children) {
      const b = fila.querySelector("button");
      const elegida = normal(principal) === normal(b.dataset.nombre);
      b.disabled = firmada.checked;
      const pendiente = elegida && !firmada.checked;
      b.setAttribute("aria-label", (pendiente ? "Cancelar la petición de firma de " : "Pedir la firma de ") + b.dataset.nombre);
      b.querySelector(".firmaPendiente").hidden = !pendiente;
      b.setAttribute("aria-pressed", String(elegida));
      fila.querySelector("input").checked =
        (elegida && firmada.checked) ||
        !!actual?.otrasFirmas?.some((n) => normal(n) === normal(b.dataset.nombre));
    }
  }
  // La primera firma sigue en los campos comunes del Pasaporte.
  function elegirFirma(nombre, hecha) {
    const nombres = new Set(actual.otrasFirmas || []);
    if (firmada.checked && firma.value.trim()) nombres.add(firma.value.trim());
    for (const n of nombres) if (normal(n) === normal(nombre)) nombres.delete(n);
    if (hecha || !nombres.size) {
      firma.value = hecha ? nombre : "";
      firmada.checked = hecha;
    } else {
      firma.value = nombres.values().next().value;
      nombres.delete(firma.value);
      firmada.checked = true;
    }
    actual.otrasFirmas = [...nombres];
    firma.dispatchEvent(new Event("input"));
  }
  firma.addEventListener("input", () => {
    if (actual?.otrasFirmas)
      actual.otrasFirmas = actual.otrasFirmas.filter(
        (n) => n !== firma.value.trim(),
      );
    marcar();
  });
  firmada.addEventListener("change", () => {
    if (
      !$("fichaComic").hidden &&
      actual &&
      !firmada.checked &&
      actual.otrasFirmas?.length
    ) {
      firma.value = actual.otrasFirmas.shift();
      firmada.checked = true;
    }
    marcar();
  });
  const botonCreditos = $("buscarCreditos"),
    avisoCreditos = $("avisoCreditos");
  botonCreditos.onclick = async () => {
    const ficha = actual,
      codigo = ficha?.codigo;
    const aviso =
      "No se han encontrado créditos para este ISBN. Puedes añadirlos en Editar edición y créditos.";
    botonCreditos.disabled = true;
    avisoCreditos.hidden = false;
    avisoCreditos.textContent =
      "Consultando el ISBN en Open Library y Google Books…";
    try {
      const libro = await consultarCreditos(codigo);
      if (
        actual !== ficha ||
        codigo !== actual?.codigo ||
        actual.creditos.length
      )
        return;
      if (!libro?.creditos.length) {
        avisoCreditos.textContent = aviso;
        return;
      }
      actual.creditos = libro.creditos;
      pintar();
      avisoCreditos.hidden = false;
      avisoCreditos.textContent =
        "Créditos de " + libro.fuente + ". Revísalos antes de guardar.";
    } catch {
      if (actual === ficha && codigo === actual?.codigo)
        avisoCreditos.textContent =
          "No se ha podido consultar el ISBN. Vuelve a intentarlo.";
    } finally {
      botonCreditos.disabled = false;
    }
  };
  const filtro = $("filtroCreditos");
  function filtrar() {
    const consulta = normal(filtro.value);
    let total = 0;
    for (const fila of $("creditosComic").children) {
      fila.hidden = !normal(fila.dataset.credito).includes(consulta);
      if (!fila.hidden) total++;
    }
    $("sinCoincidenciasCredito").hidden = !consulta || total > 0;
  }
  filtro.oninput = filtrar;
  filtro.onkeydown = (e) => {
    if (e.key === "Enter") e.preventDefault();
  };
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
    const ref = porCodigoComic(codigo) || porReferenciaComic(datos.referencia);
    $("editorialComic").textContent = editorial || (esLibro() ? "Ficha del libro" : "Ficha del cómic");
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
    $("origenComic").textContent = ref?.url?.startsWith("https://www.marvel.com/") ? "Ver original" : "Ver ficha";
    if (url) $("origenComic").href = url;
    document.querySelector("#vistaComic + .notaCubierta")?.remove();
    $("vistaComic")?.remove();
    const portada = portadaComic(datos);
    if (portada) {
      portada.id = "vistaComic";
      portada.alt = "Portada del catálogo";
      $("foto").after(portada);
    }
    $("desvincularComic").hidden = !actual;
    $("totalCreditos").textContent = creditos.length ? " (" + creditos.length + ")" : "";
    $("equipoComic").hidden = !creditos.length;
    $("sinCreditos").hidden = !!creditos.length;
    $("abrirCredito").textContent = creditos.length ? "Añadir otra persona" : "Añadir una persona";
    avisoCreditos.hidden = true;
    botonCreditos.hidden = !!creditos.length || !/^97[89]\d{10}$/.test(codigo);
    $("creditosComic").replaceChildren();
    $("quitarCreditos").replaceChildren();
    for (const [i, [nombre, rol]] of creditos.entries()) {
      const b = boton("", () => {
        firma.value = normal(firma.value) === normal(nombre) ? "" : nombre;
        firma.dispatchEvent(new Event("input"));
      });
      b.dataset.nombre = nombre;
      const t = crear("span", nombre);
      const estado = crear("small", "Por firmar");
      estado.className = "firmaPendiente";
      t.append(crear("small", rol), estado);
      b.append(t);
      const fila = crear("div", "");
      fila.dataset.credito = nombre + " " + rol;
      const etiqueta = crear("label", "Ya la tengo");
      const check = document.createElement("input");
      check.type = "checkbox";
      check.setAttribute("aria-label", "Ya tengo la firma de " + nombre);
      check.onchange = () => elegirFirma(nombre, check.checked);
      etiqueta.prepend(check);
      fila.append(b, etiqueta);
      $("creditosComic").append(fila);
      $("quitarCreditos").append(
        boton("−  " + nombre + " · " + rol, () => {
          actual.creditos.splice(i, 1);
          actual.creditosEditados = true;
          pintar();
        }),
      );
    }
    filtro.hidden = creditos.length < 10;
    if (filtro.hidden) filtro.value = "";
    filtrar();
    marcar();
  }
  function cargar(f) {
    cerrar();
    filtro.value = "";
    actual = datosComic(f);
    $("editorComic").value = actual?.editorial || "";
    $("codigoComic").value = actual?.codigo || "";
    $("codigoComic").setCustomValidity("");
    $("editarComic").open = false;
    $("firmantesComic").open = true;
    $("personasComic").replaceChildren();
    $("funcionCredito").value = esLibro() ? "Autoría" : "Guion";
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
    if (codigo !== (actual.codigo || "")) {
      // Al cambiar el ISBN, no arrastrar créditos del catálogo anterior.
      const previos = edicionLocal(actual)?.creditos;
      if (previos?.length)
        actual.creditos = actual.creditos.filter(([n, rol]) =>
          !previos.some(([nombre, funcion]) => n === nombre && rol === funcion));
      filtro.value = "";
      actual.codigo = codigo;
      delete actual.creditosEditados;
      actual.referencia = actual.google = actual.libro = actual.cubierta = "";
      actual.fecha = actual.paginas = actual.formato = actual.fuente = "";
      actual = completarEdicion(actual);
    }
    pintar();
  }
  $("editorComic").oninput = $("codigoComic").oninput = editar;
  $("desvincularComic").onclick = () => cargar(null);
  $("abrirCredito").onclick = () => {
    $("editarComic").open = true;
    $("nuevoCredito").focus();
  };
  $("nuevoCredito").oninput = (e) => {
    $("personasComic").replaceChildren(
      ...sugerenciasCredito(e.target.value).map((nombre) => new Option(nombre, nombre)),
    );
  };
  $("nuevoCredito").onkeydown = (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      $("anadirCredito").click();
    }
  };
  $("anadirCredito").onclick = () => {
    const n = $("nuevoCredito"),
      nombre = n.value.trim(),
      rol = $("funcionCredito").value;
    if (!nombre) {
      n.focus();
      return;
    }
    editar();
    filtro.value = "";
    if (
      paraGuardarComic(actual).creditos.length < 32 &&
      !actual.creditos.some(([x, r]) => x === nombre && r === rol)
    )
      actual.creditos.push([nombre, rol]);
    n.value = "";
    $("firmantesComic").open = true;
    pintar();
    $("creditosComic").lastElementChild?.scrollIntoView({block: "center"});
  };
  function resultados(opciones, aviso) {
    lista.replaceChildren();
    mensaje.textContent =
      aviso +
      (opciones.length > 50
        ? " Se muestran las primeras 50 fichas. Afina la búsqueda o usa Ver imágenes."
        : "");
    for (const f of opciones.slice(0, 50)) {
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
    const conservar =
      actual?.codigo || actual?.referencia || actual?.creditos?.length;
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
    const encontrados = q.length >= 2 ? localesDeSeccion(q) : [];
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
        const libros = await buscarLibros(q, control.signal, esLibro());
        if (peticion !== control) return;
        const local = localesDeSeccion(q);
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
