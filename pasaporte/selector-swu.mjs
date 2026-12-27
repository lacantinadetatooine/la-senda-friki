import {
  leerFicha,
  resolverFicha,
  desdeReferencia,
  cargarPrecios,
  precioSWU,
  resumen,
} from "./mercado.mjs?v=42";
import {
  cargarSWU,
  leerEnlace,
  resolverEnlace,
  versionesSWU,
} from "./swu.mjs?v=42";

const $ = (id) => document.getElementById(id);
function elemento(tag, text, clase) {
  const n = document.createElement(tag);
  if (text) n.textContent = text;
  if (clase) n.className = clase;
  return n;
}
export function imagenOficial(f) {
  const img = elemento("img");
  img.classList.toggle("base-swu", !!f.base);
  img.alt = f.titulo + " · " + f.codigo;
  img.referrerPolicy = "no-referrer";
  img.loading = "lazy";
  img.onerror = () =>
    img.replaceWith(elemento("span", "Imagen no disponible", "sinImagenSWU"));
  if (f.foto) img.src = f.foto;
  else return elemento("span", "Imagen no disponible", "sinImagenSWU");
  return img;
}
export function selectorSWU({ seleccionar, actual, titulo, enColeccion }) {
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
      "Toca tu carta para elegirla. Se guardará la referencia en lugar de la foto. Precios orientativos por acabado.";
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
      if (enColeccion?.(f))
        btn.append(elemento("span", "Ya la tienes", "yaGuardada"));
      if (f.sub) btn.append(elemento("small", f.sub));
      btn.append(
        elemento("small", f.coleccion),
        elemento("small", f.firma || "Ilustrador sin confirmar"),
      );
      const precio = elemento("small");
      btn.append(precio);
      cargarPrecios().then((d) => {
        const r = resumen(f.juego ? f.precio : precioSWU(f, d));
        precio.textContent = r
          ? [r.valor, r.euros].filter(Boolean).join(" · ")
          : "Sin cotización";
      });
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
    const otra = leerFicha(enlace);
    if (!otra && !leerEnlace(enlace)) {
      aviso.textContent =
        "Enlace no reconocido. Consulta «¿Qué enlaces puedo pegar?» o prueba por código.";
      return;
    }
    aviso.textContent = "Buscando la impresión…";
    const idx = otra ? null : await cargarSWU();
    const filas = otra
      ? await resolverFicha(otra).catch(() => null)
      : resolverEnlace(enlace, idx);
    if (id !== intento || !$("editor").open) return;
    if (!filas) {
      aviso.textContent =
        "No se pudo consultar esa carta. Comprueba el enlace o vuelve a intentarlo.";
      return;
    }
    if (!filas.length) {
      aviso.textContent =
        idx || otra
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
    if (f.juego) {
      const otras = await desdeReferencia(f.ref, true).catch(() => []);
      if (id !== intento || !$("editor").open) return;
      if (otras.length) mostrar(otras);
      else aviso.textContent = "No se pudieron cargar las versiones.";
      return;
    }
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
  return { cerrar, versiones, buscar, mostrar };
}
