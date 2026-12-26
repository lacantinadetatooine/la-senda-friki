import {
  cargarSWU,
  leerEnlace,
  resolverEnlace,
  versionesSWU,
} from "./swu.mjs?v=23";

const $ = (id) => document.getElementById(id);
function elemento(tag, text, clase) {
  const n = document.createElement(tag);
  if (text) n.textContent = text;
  if (clase) n.className = clase;
  return n;
}
export function imagenOficial(f) {
  const img = elemento("img");
  img.alt = f.titulo + " · " + f.codigo;
  img.referrerPolicy = "no-referrer";
  img.loading = "lazy";
  img.onerror = () =>
    img.replaceWith(elemento("span", "Imagen no disponible", "sinImagenSWU"));
  if (f.foto) img.src = f.foto;
  else return elemento("span", "Imagen no disponible", "sinImagenSWU");
  return img;
}
export function selectorSWU({ seleccionar, actual, titulo }) {
  let intento = 0;
  const ventana = $("selectorSWU"),
    detalle = $("detalleSWU"),
    aviso = $("avisoSWU");
  function cerrar() {
    intento++;
    detalle.close();
    ventana.close();
    $("urlSWU").value = "";
    aviso.textContent = "";
  }
  function usar(f) {
    cerrar();
    seleccionar(f);
  }
  function ampliar(f, elegir) {
    $("nombreSWU").textContent = f.titulo + " · " + f.codigo;
    $("imagenSWU").replaceChildren(imagenOficial(f));
    $("usarSWU").hidden = !elegir;
    $("usarSWU").onclick = () => usar(f);
    detalle.showModal();
  }
  function mostrar(filas) {
    $("pistaSWU").textContent =
      "Toca tu carta para elegirla. Se guardará la referencia oficial en lugar de la foto.";
    const lista = $("opcionesSWU");
    lista.replaceChildren();
    for (const f of filas) {
      const item = elemento("article"),
        btn = elemento("button", null, "elegirSWU");
      btn.type = "button";
      btn.setAttribute("aria-pressed", String(f.ref === actual()?.ref));
      btn.append(
        imagenOficial(f),
        elemento("b", f.version + " · " + f.codigo.replace(" ", "\u00a0")),
        elemento("strong", f.titulo),
      );
      if (f.sub) btn.append(elemento("small", f.sub));
      btn.append(
        elemento("small", f.coleccion),
        elemento("small", f.firma || "Ilustrador sin confirmar"),
      );
      btn.onclick = () => usar(f);
      const zoom = elemento("button", "Ampliar", "enlace");
      zoom.type = "button";
      zoom.setAttribute("aria-label", "Ampliar " + f.codigo + " " + f.version);
      zoom.onclick = () => ampliar(f, true);
      item.append(btn, zoom);
      lista.append(item);
    }
    if (!ventana.open) ventana.showModal();
    ventana.scrollTop = 0;
  }
  async function buscar() {
    const enlace = $("urlSWU").value.trim();
    const id = ++intento;
    if (!leerEnlace(enlace)) {
      aviso.textContent =
        "Usa «Copiar enlace» en la ficha de starwarsunlimited.com.";
      return;
    }
    aviso.textContent = "Buscando la impresión…";
    const idx = await cargarSWU();
    if (id !== intento) return;
    const filas = resolverEnlace(enlace, idx);
    if (!filas.length) {
      aviso.textContent = idx
        ? "Esa referencia no está en el catálogo. Busca por título o código."
        : "No se pudo cargar el catálogo. Vuelve a intentarlo.";
      return;
    }
    if (filas.length === 1 && !$("foto").hasAttribute("src")) usar(filas[0]);
    else {
      $("urlSWU").value = "";
      aviso.textContent = "";
      mostrar(filas);
    }
  }
  async function versiones(f, automatico = false) {
    const id = ++intento,
      antes = titulo();
    const idx = await cargarSWU();
    if (id !== intento || antes !== titulo() || !$("editor").open) return;
    const filas = versionesSWU(f, idx);
    if (automatico && filas.length < 2) return;
    if (!filas.length) {
      $("estadoFoto").textContent = idx
        ? "No he encontrado versiones con ese título. Prueba el enlace oficial o el código."
        : "No se pudo cargar el catálogo.";
      return;
    }
    mostrar(filas);
  }
  $("versionesSWU").onclick = () => versiones(actual() || { titulo: titulo() });
  $("ampliarSWU").onclick = () => {
    if (actual()) ampliar(actual(), false);
  };
  $("mantenerSWU").onclick = () => ventana.close();
  $("buscarSWU").onclick = buscar;
  $("urlSWU").oninput = () => {
    intento++;
    aviso.textContent = "";
  };
  $("urlSWU").onkeydown = (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      buscar();
    }
  };
  return { cerrar, versiones, buscar };
}
