import { tipoVisible, fichaGuardada, portadaAlternativa } from "./biblioteca.mjs?v=42";
import { crearGaleria, leerFigura } from "./galeria.mjs?v=45";
import {
  crearComics,
  completarEdicion,
  portadaComic,
  paraGuardarComic,
  claveComic,
} from "./comics.mjs?v=45";
import {
  indiceCarta,
  coincideCarta,
  ordenarPortadas,
} from "./buscador.mjs?v=42";
import {
  variantesDe,
  nuevasVariantes,
  rotuloVariante,
  datosVariante,
} from "./variantes.mjs?v=42";
import {
  familia,
  compararVersiones,
  recuento,
  nombreVersion,
  edicionDe,
} from "./versiones.mjs?v=42";
import { admitePrecio, cotizarFoto, catalogoSWU } from "./cotizacion.mjs?v=42";
import {
  juego,
  varianteCarta,
  rolesFirma,
  detallesFirma,
  tieneFirma,
  autor,
  rareza,
  agrupar,
  secciones as organizar,
  mismaCarta,
  duplicada,
  anteriores,
} from "./coleccion.mjs?v=42";
import {
  cargarPrecios,
  precioSWU,
  valorColeccion,
  resumen,
  desdeReferencia,
} from "./mercado.mjs?v=42";
import { cargarSWU } from "./swu.mjs?v=42";
import { selectorSWU, imagenOficial } from "./selector-swu.mjs?v=42";
import { cargarMagic, reconocerMagic, buscarMagic } from "./magic.mjs?v=36";
import { conEdicion, porTitulo, tituloCoincide } from "./ediciones.mjs?v=29";
import {
  cargarArtistas,
  reconocerEdicion,
  sugerencias,
} from "./artistas.mjs?v=23";
import { cargarCartas, reconocerCarta } from "./catalogo.mjs?v=23";
import {
  buscarCodigo,
  codigoEnTexto,
  codigoComicEnTexto,
  porCodigoComic,
  esExclusiva,
  porPortada,
  decodificar,
  tipoCodigo,
} from "./codigos.mjs?v=45";
import { crearEscaner } from "./escaner.mjs?v=45";
import { crearVisor } from "./visor.mjs?v=23";
import {
  extraer,
  leer,
  sinMargenes,
  personaje,
  porSubtitulo,
} from "./lectura.mjs?v=26";
import { cruzar, gruposMochila, normal } from "./coincidencias.mjs?v=37";
import { url, clavePublica } from "./config.js";
const $ = (id) => document.getElementById(id);
const show = (id, visible = true) => ($(id).hidden = !visible);
const txt = (id, text) => ($(id).textContent = text);
const icon = (name) => $("ico-" + name).content.cloneNode(true);
const campo = (form, n) => $(form).elements.namedItem(n);
const el = (tag, text, clase) => {
  const a = document.createElement(tag);
  if (text != null) a.textContent = text;
  if (clase) a.className = clase;
  return a;
};
const clases = {
  comic: ["Cómic", "book-open"],
  funko: ["Funko", "box"],
  carta: ["Carta", "layers"],
  libro: ["Libro", "book"],
};
const pagina = new URL("pasaporte.html", location.href).href;
let api,
  usuario,
  perfil,
  agenda = [],
  piezas = [],
  modo = "entrar",
  google = false,
  edicion,
  tipo,
  libro = false,
  filtro = "",
  fotoNueva,
  version = 0,
  editorId = 0;
let ocupado = false,
  leyendo = false;
function aviso(texto = "", error = false) {
  const a = $("alerta");
  (
    document.querySelector("dialog[open]") || document.querySelector("main")
  ).prepend(a);
  a.textContent = texto;
  a.classList.toggle("error", error);
  a.hidden = !texto;
}
function mensaje(e) {
  const s = e.message || "";
  if (s.includes("invitacion_invalida"))
    return "El código no es válido para tu cuenta, ya se usó o ha caducado.";
  if (s.includes("acceso_existente")) return "El pasaporte ya está activo.";
  if (s.includes("limite_piezas"))
    return "Puedes guardar hasta 30 Funkos. Las cartas y los cómics no tienen límite de cantidad.";
  if (e.code === "42501")
    return "Tu acceso al pasaporte no está activo. Consulta Mi cuenta.";
  if (e.code === "invalid_credentials")
    return "Revisa tu correo y contraseña de La Senda Friki.";
  if (e.code === "email_not_confirmed")
    return "Confirma tu dirección de correo antes de entrar.";
  if (
    e.code === "email_address_not_authorized" ||
    e.code === "unexpected_failure" ||
    s.includes("sending")
  )
    return "El servicio de correo está en pruebas y solo admite direcciones autorizadas.";
  if (e.status === 429)
    return "Se ha alcanzado el límite de intentos. Espera antes de volver a probar.";
  if (e.code === "weak_password")
    return "Usa una contraseña más larga y difícil de adivinar.";
  if (e.code === "same_password")
    return "Elige una contraseña distinta a la anterior.";
  if (e.code === "session_not_found" || e.status === 401)
    return "Vuelve a iniciar sesión para continuar.";
  return (
    e.publico ||
    "No se ha podido completar la operación. Revisa la conexión e inténtalo de nuevo."
  );
}
async function tarea(fn) {
  if (ocupado) return;
  ocupado = true;
  aviso();
  const controles = [...document.querySelectorAll("button:not(:disabled)")];
  controles.forEach((b) => (b.disabled = true));
  try {
    await fn();
  } catch (e) {
    if (e.code === "42501") {
      limpiar();
      if (usuario) {
        perfil = await rpc("lsf_cuenta").catch(() => ({ plan: "gratis" }));
        cabecera();
      }
    }
    aviso(mensaje(e), true);
  } finally {
    ocupado = false;
    controles.forEach((b) => (b.disabled = false));
    $("vaciar").disabled = $("confirmarBorrado").value !== "BORRAR";
    $("guardar").disabled = leyendo;
  }
}
async function rpc(func, params = {}) {
  const { data, error } = await api.rpc(func, params);
  if (error) throw error;
  return data;
}
const pasaporte = (accion, pieza = {}) =>
  rpc("lsf_pasaporte", { accion, pieza });
const activo = () => ["beta", "premium"].includes(perfil?.plan);
function limpiar() {
  version++;
  editorId++;
  piezas = [];
  observador?.disconnect();
  for (const id of ["juego", "autor"]) $(id).replaceChildren();
  $("orden").value = "precio-desc";
  $("buscarMisCartas").value = $("versionCarta").value = "";
  buscarEnLista = () => {};
  cerrarFirmas();
  edicion = null;
  fotoNueva = undefined;
  originalFoto = null;
  filtro = "";
  $("estado").value = "";
  for (const d of document.querySelectorAll("dialog[open]")) d.close();
  for (const id of ["pieza", "auth", "perfil", "canjear"]) $(id).reset();
  for (const id of ["lista", "opciones"]) $(id).replaceChildren();
  for (const id of [
    "correo",
    "vigencia",
    "saludo",
    "recuento",
    "plan",
    "planMochila",
  ])
    txt(id, "");
  $("confirmarBorrado").value = "";
  $("foto").removeAttribute("src");
  show("foto", false);
  show("zona", false);
  show("cuenta", false);
}
function acceso(pantalla = "entrar") {
  modo = pantalla;
  const nueva = modo === "registro",
    recuperar = modo === "recuperar",
    clave = modo === "clave";
  show("carga", false);
  show("entrada");
  show("zona", false);
  show("cuenta", false);
  show("autenticacion");
  show("tabs", !recuperar && !clave);
  show("olvido", !clave);
  show("labelEmail", !clave);
  show("labelClave", !recuperar);
  show("google", google && !recuperar && !clave);
  show("separador", !$("google").hidden);
  show("beta", nueva || recuperar);
  for (const id of ["entrar", "registro"])
    $(id).setAttribute("aria-pressed", String(modo === id));
  txt(
    "olvido",
    recuperar || nueva ? "Volver a entrar" : "He olvidado mi contraseña",
  );
  txt(
    "tituloAuth",
    nueva
      ? "Crea tu cuenta"
      : recuperar
        ? "Recupera el acceso"
        : clave
          ? "Elige otra contraseña"
          : "Entra en tu cuenta",
  );
  txt(
    "infoAuth",
    nueva
      ? "La cuenta es gratuita. El pasaporte requiere Premium o invitación."
      : recuperar
        ? "Te enviaremos un enlace si la cuenta está registrada."
        : clave
          ? "Elige al menos 10 caracteres."
          : "Usa tu correo y la contraseña de La Senda Friki.",
  );
  txt(
    "enviar",
    nueva
      ? "Crear cuenta"
      : recuperar
        ? "Enviar enlace"
        : clave
          ? "Guardar contraseña"
          : "Entrar",
  );
  const pass = campo("auth", "clave");
  pass.disabled = recuperar;
  pass.value = "";
  pass.type = "password";
  pass.autocomplete = nueva || clave ? "new-password" : "current-password";
  pass.minLength = nueva || clave ? 10 : 1;
  pass.placeholder = nueva || clave ? "Mínimo 10 caracteres" : "Tu contraseña";
  campo("auth", "email").disabled = clave;
  $("ver").replaceChildren(icon("eye"));
  $("ver").setAttribute("aria-label", "Mostrar contraseña");
}
function cabecera() {
  show("carga", false);
  show("entrada", false);
  show("zona");
  show("cuenta");
  txt("saludo", perfil.alias ? "Hola, " + perfil.alias : "Mi colección");
  txt(
    "plan",
    { beta: "Beta", premium: "Premium", gratis: "Gratis" }[perfil.plan],
  );
  txt("planMochila", "Pasaporte · " + $("plan").textContent);
  show("bloqueado", !activo());
  show("secciones", activo());
  show("coleccion", activo() && seccion === "coleccion");
  show("mochila", activo() && seccion === "mochila");
  show("firmas", activo() && seccion === "firmas");
  const firmadas = piezas.filter(tieneFirma).length;
  txt(
    "recuento",
    activo()
      ? piezas.length +
          (piezas.length === 1 ? " pieza" : " piezas") +
          " · " +
          firmadas +
          (firmadas === 1 ? " firmada" : " firmadas")
      : "Cuenta gratuita",
  );
}
async function refrescar() {
  const n = ++version;
  const datos = await rpc("lsf_cuenta");
  if (n !== version) return;
  perfil = datos;
  const lista = activo() ? await pasaporte("lista") : [];
  if (n !== version) return;
  for (const p of lista) {
    if (p.tipo === "comic" && p.comic) p.comic = completarEdicion(p.comic);
  }
  piezas = lista;
  if (lista.some((p) => p.swu && (!p.rareza || !p.autor))) {
    Promise.all([cargarSWU(), cargarPrecios()]).then(([idx, d]) => {
      if (lista !== piezas) return;
      for (const p of lista) {
        if (!p.swu) continue;
        p.rareza ||= rareza(d?.swu[p.swu]?.[3]);
        p.autor ||= idx?.porId.get(p.swu)?.firma || null;
      }
      if (
        $("orden").value === "rareza" ||
        $("orden").value === "autor" ||
        $("juego").value
      )
        pintar();
    });
  }
  if (activo()) {
    await obtenerFirmas(n);
    if (n !== version) return;
  } else cerrarFirmas();
  cabecera();
  pintar();
  if (activo()) mostrarSeccion(seccion);
}
async function iniciar() {
  const { data, error } = await api.auth.getUser();
  if (error || !data.user) {
    limpiar();
    acceso();
    return;
  }
  usuario = data.user;
  await refrescar();
}
async function salir() {
  const { error } = await api.auth.signOut({ scope: "local" });
  if (error) throw error;
  limpiar();
  usuario = null;
  perfil = null;
  acceso();
  aviso("Has cerrado la sesión.");
}
$("entrar").onclick = () => {
  aviso();
  acceso();
};
$("registro").onclick = () => {
  aviso();
  acceso("registro");
};
$("olvido").onclick = () => {
  aviso();
  acceso(modo === "entrar" ? "recuperar" : "entrar");
};
$("ver").onclick = () => {
  const p = campo("auth", "clave");
  const visible = p.type === "password";
  p.type = visible ? "text" : "password";
  $("ver").replaceChildren(icon(visible ? "eye-off" : "eye"));
  $("ver").setAttribute(
    "aria-label",
    visible ? "Ocultar contraseña" : "Mostrar contraseña",
  );
};
$("google").onclick = () =>
  tarea(async () => {
    const { error } = await api.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: pagina },
    });
    if (error) throw error;
  });
$("auth").onsubmit = (e) => {
  e.preventDefault();
  tarea(async () => {
    const email = campo("auth", "email").value.trim(),
      password = campo("auth", "clave").value;
    if (modo === "clave") {
      const { error } = await api.auth.updateUser({ password });
      if (error) throw error;
      await salir();
      aviso("Contraseña guardada. Entra de nuevo.");
      return;
    }
    if (modo === "recuperar") {
      const { error } = await api.auth.resetPasswordForEmail(email, {
        redirectTo: pagina,
      });
      if (error) throw error;
      acceso();
      aviso(
        "Si existe una cuenta, recibirás un enlace. Ábrelo en este navegador.",
      );
      return;
    }
    if (modo === "registro") {
      const { data, error } = await api.auth.signUp({
        email,
        password,
        options: { emailRedirectTo: pagina },
      });
      if (error) throw error;
      if (!data.session) {
        acceso();
        aviso(
          "Comprueba tu correo y abre el enlace de confirmación. Si ya tenías cuenta, entra con tu contraseña.",
        );
        return;
      }
    } else {
      const { error } = await api.auth.signInWithPassword({ email, password });
      if (error) throw error;
    }
    $("auth").reset();
    await iniciar();
  });
};
$("salir").onclick = () => tarea(salir);
function ajustes() {
  aviso();
  txt("correo", usuario.email);
  txt(
    "vigencia",
    activo()
      ? $("plan").textContent +
          " hasta el " +
          new Date(perfil.hasta).toLocaleDateString("es-ES")
      : "Cuenta gratuita",
  );
  campo("perfil", "alias").value = perfil.alias;
  for (const n of ["avisos", "semanal"]) campo("perfil", n).checked = perfil[n];
  $("eventos").open = perfil.avisos;
  $("opciones").replaceChildren();
  for (const ev of agenda) {
    const l = el("label", null, "check"),
      i = el("input");
    i.type = "checkbox";
    i.value = ev.id;
    i.checked = perfil.eventos.includes(ev.id);
    l.append(i, ev.nombre);
    $("opciones").append(l);
  }
  $("confirmarBorrado").value = "";
  $("canjear").reset();
  $("vaciar").disabled = true;
  $("ajustes").querySelector(".peligro").open = false;
  $("ajustes").showModal();
}
$("cuenta").onclick = $("configurar").onclick = ajustes;
campo("perfil", "avisos").onchange = (e) => {
  $("eventos").open = e.target.checked;
};
$("perfil").onsubmit = (e) => {
  e.preventDefault();
  tarea(async () => {
    const cambios = campo("perfil", "avisos").checked;
    const seguidos = agenda.length
      ? [...$("opciones").querySelectorAll("input:checked")].map((i) => i.value)
      : perfil.eventos;
    if (cambios && !seguidos.length) {
      $("eventos").open = true;
      aviso("Elige al menos un evento para recibir sus cambios.", true);
      return;
    }
    await rpc("lsf_preferencias", {
      apodo: campo("perfil", "alias").value.trim(),
      cambios,
      boletin: campo("perfil", "semanal").checked,
      seguidos,
    });
    $("ajustes").close();
    await refrescar();
    aviso("Preferencias guardadas.");
  });
};
$("confirmarBorrado").oninput = (e) =>
  ($("vaciar").disabled = e.target.value !== "BORRAR");
$("vaciar").onclick = () =>
  tarea(async () => {
    await rpc("lsf_vaciar_pasaporte", {
      confirmacion: $("confirmarBorrado").value,
    });
    $("ajustes").close();
    await refrescar();
    aviso("Colección eliminada.");
  });
function grupo(id, valor, seleccion) {
  $(id).replaceChildren();
  for (const key of id === "tipos"
    ? ["", ...Object.keys(clases)]
    : Object.keys(clases)) {
    const btn = el("button");
    btn.type = "button";
    btn.setAttribute("aria-pressed", String(valor === key));
    if (id === "categorias") {
      btn.append(icon(clases[key][1]));
      btn.disabled = leyendo;
    }
    btn.append(key ? clases[key][0] + (id === "tipos" ? "s" : "") : "Todo");
    btn.onclick = () => seleccion(key);
    $(id).append(btn);
  }
}
const eventoNombre = (id) => agenda.find((e) => e.id === id)?.nombre || id;
function mostrarPrecio(destino, f, precio, variante, compacto = false) {
  destino.replaceChildren();
  const distinta = variante && variante !== (f.normal ? "normal" : "especial");
  const r = resumen(precio);
  if (!r || distinta) {
    destino.textContent = distinta
      ? "Revisa la versión para ver su precio."
      : "Sin cotización para esta edición";
    return;
  }
  const link = el("a", null, "oferta");
  link.href = precio.enlace;
  link.target = "_blank";
  link.rel = "noopener noreferrer";
  link.title = f.codigo + " · " + r.detalle;
  const valor = el("span", r.euros || r.valor, "importe");
  if (r.euros) valor.append(el("small", r.valor));
  const fuente = el("span", precio.fuente, "fuente");
  fuente.insertAdjacentHTML("beforeend", Senda.icon("external"));
  link.append(valor, fuente);
  destino.append(link);
  if (compacto) {
    const fecha =
      precio.fecha &&
      new Date(precio.fecha).toLocaleDateString("es-ES", {
        day: "2-digit",
        month: "2-digit",
      });
    destino.append(
      el(
        "small",
        [f.codigo, (precio.consulta ? "Consulta " : "Guía ") + fecha]
          .filter(Boolean)
          .join(" · "),
      ),
    );
  } else {
    destino.append(
      el("small", r.detalle),
      el(
        "small",
        "Precio orientativo. Abre el mercado para comprobar las ofertas de tu versión.",
      ),
    );
  }
}
async function cargarFicha(p) {
  if (p.swu) return (await cargarSWU())?.porId.get(p.swu);
  if (p.mercado) return desdeReferencia(p.mercado).catch(() => null);
}
function opcionesFiltro(id, texto, opciones) {
  const sel = $(id),
    valor = sel.value;
  sel.replaceChildren(new Option(texto, ""));
  for (const [clave, nombre] of opciones) sel.add(new Option(nombre, clave));
  if (opciones.has(valor)) sel.value = valor;
}
function filtrosColeccion() {
  const cartas = piezas.filter((p) => p.tipo === "carta");
  const visible = (!filtro || filtro === "carta") && cartas.length;
  show("filtrosCartas", visible);
  if (!visible) $("buscarMisCartas").value = "";
  const juegos = new Map(cartas.map((p) => [juego(p), juego(p)]));
  opcionesFiltro("juego", "Todas", juegos);
  const coleccion = visible ? $("juego").value : "";
  const autores = cartas
    .filter((p) => juego(p) === coleccion && autor(p))
    .map((p) => autor(p))
    .sort((a, b) => a.localeCompare(b, "es"));
  opcionesFiltro(
    "autor",
    coleccion ? "Todos" : "Elige colección",
    new Map(autores.map((a) => [normal(a), a])),
  );
  $("autor").disabled = !autores.length;
  return {
    tipo: filtro,
    estado: $("estado").value,
    coleccion,
    variante: visible ? $("versionCarta").value : "",
    artista: coleccion ? $("autor").value : "",
    orden: visible ? $("orden").value : "",
  };
}
function cabeceraGrupo(titulo, n) {
  const h = el("h3", null, "cabecera-grupo");
  h.append(titulo);
  h.append(el("span", String(n)));
  return h;
}
let observador,
  ultimaVista = 0;
function renovarMercado() {
  if (
    !document.hidden &&
    seccion === "coleccion" &&
    perfil &&
    activo() &&
    !ocupado &&
    !document.querySelector("dialog[open]") &&
    Date.now() - ultimaVista > 3600000 &&
    piezas.some((p) => p.swu || p.mercado || admitePrecio(p))
  )
    pintar();
}

document.addEventListener("visibilitychange", renovarMercado);
setInterval(renovarMercado, 300000);
// La valoración abarca el juego entero, incluso las cartas fuera de pantalla.
// El listado comparte las consultas y sigue cargando imágenes bajo demanda.
async function cotizacionPieza(p) {
  const consulta = admitePrecio(p)
    ? await cotizarFoto(p, async (ids) =>
        p.conFoto
          ? identificarPrecio(await pasaporte("foto", { id: p.id }), ids)
          : null,
      )
    : null;
  const f = consulta ? consulta.f : await cargarFicha(p);
  const dato = !f
    ? null
    : f.juego
      ? f.precio
      : precioSWU(f, await cargarPrecios());
  return { consulta, f, dato };
}
function rotuloValor(grupo, cantidad, filtrado) {
  const rotulo = el("small", null, "valor-coleccion");
  const titulo = el("b", "Calculando…");
  const nota = el("em");
  rotulo.append("Reventa sin firmas ", titulo, " ", nota);
  grupo.append(rotulo);
  return ({ total, valoradas, revisadas }) => {
    const completo = revisadas === cantidad;
    titulo.textContent = total
      ? "≈ " + total
      : completo
        ? "Sin cotización"
        : "Calculando…";
    nota.textContent = [
      completo
        ? valoradas + " de " + cantidad + " con precio"
        : "Revisando " + revisadas + " de " + cantidad,
      filtrado ? "Colección completa" : "",
    ]
      .filter(Boolean)
      .join(" · ");
  };
}
// Añadir desde la colección siempre abre un alta independiente.
async function otraVersion({ p, f, consulta }) {
  if (ocupado) return;
  $("misVersiones").close();
  await abrir();
  if (f) return selector.versiones(f);
  if (consulta?.versiones) {
    const id = editorId;
    const opciones = await consulta.versiones().catch(() => []);
    if (editorId !== id || !$("editor").open) return;
    if (opciones.length) return selector.mostrar(opciones);
  }
  completar({ tipo: "carta", titulo: p.titulo, obra: p.obra });
  campo("pieza", "variante").value =
    varianteCarta(p) === "normal" ? "especial" : "normal";
}
// Algunas ediciones solo están disponibles en la segunda web oficial.
function respaldoOP(img) {
  const origen = "https://en.onepiece-cardgame.com/images/cardlist/card/";
  if (!img.src?.startsWith(origen)) return;
  const fallo = img.onerror;
  img.onerror = () => {
    img.onerror = fallo;
    img.src = img.src.replace(
      origen,
      "https://asia-en.onepiece-cardgame.com/images/cardlist/card/",
    );
  };
}
function imagenEjemplar({ p, f, consulta }, contenedor) {
  const portada = consulta?.imagen || f;
  const propia = () => {
    if (!p.conFoto) return;
    pasaporte("foto", { id: p.id })
      .then((src) => {
        if (!src || !contenedor.isConnected) return;
        const img = el("img");
        img.alt = p.titulo;
        img.src = src;
        contenedor.replaceChildren(img);
      })
      .catch(() => {});
  };
  contenedor.append(icon("layers"));
  if (
    !portada?.foto ||
    (p.conFoto &&
      portada.juego !== "One Piece" &&
      !p.swu &&
      !p.mercado &&
      (tieneFirma(p) || consulta?.soloPrecio))
  )
    propia();
  else {
    const img = imagenOficial(portada);
    if (p.conFoto) img.onerror = propia;
    respaldoOP(img);
    contenedor.replaceChildren(img);
  }
}
let grupoAbierto = null;
function desplegar(grupo) {
  if (ocupado) return;
  const dialogo = $("misVersiones");
  grupoAbierto = grupo;
  const { texto } = recuento(grupo);
  txt("recuentoVersiones", "Mis cartas · " + texto);
  txt("nombreVersiones", grupo[0].p.titulo);
  const lista = $("ejemplares");
  lista.replaceChildren();
  const copias = new Map();
  for (const item of grupo) {
    const { p, f, dato } = item;
    const id = edicionDe(item);
    const n = (copias.get(id) || 0) + 1;
    copias.set(id, n);
    const fila = el("article");
    const editar = el("button", null, "editar-ejemplar");
    editar.type = "button";
    const imagen = el("span", null, "mini-edicion");
    imagenEjemplar(item, imagen);
    const info = el("span", null, "texto-edicion");
    const nombre = nombreVersion(item) + (n > 1 ? " · Copia " + n : "");
    info.append(el("strong", nombre));
    if (f?.codigo) info.append(el("small", f.codigo + " · " + f.coleccion));
    else if (p.obra) info.append(el("small", p.obra));
    const artista = p.autor || f?.firma;
    if (artista) info.append(el("small", artista));
    const firmas = [p.firmada && p.firma, p.firmaExtra].filter(
      (n) => n && n !== artista,
    );
    if (firmas.length)
      info.append(el("small", "Firma · " + firmas.join(" y ")));
    const estado = tieneFirma(p)
      ? p.firmada && p.firmaExtra
        ? "2 firmas"
        : "Firmada"
      : p.firma || p.rolFirma
        ? "Por firmar"
        : "Sin firmar";
    const linea = el("small", estado, "estado-firma");
    linea.classList.toggle("firmada", tieneFirma(p));
    linea.insertAdjacentHTML(
      "afterbegin",
      Senda.icon(tieneFirma(p) ? "check" : "pen"),
    );
    info.append(linea);
    editar.append(imagen, info, el("span", "Editar", "editar-copia"));
    editar.onclick = () => {
      dialogo.close();
      abrir(p);
    };
    fila.append(editar);
    const pie = el("div", null, "precio-edicion");
    if (f) mostrarPrecio(pie, f, dato, varianteCarta(p), true);
    else pie.textContent = "Sin cotización";
    fila.append(pie);
    lista.append(fila);
  }
  $("anadirVersion").onclick = () => otraVersion(grupo[0]);
  if (!dialogo.open) {
    dialogo.showModal();
    dialogo.scrollTop = 0;
  }
}
$("misVersiones").addEventListener("close", () => {
  grupoAbierto = null;
  $("ejemplares").replaceChildren();
  $("anadirVersion").onclick = null;
});
// Conserva el lugar de la primera coincidencia según la ordenación elegida,
// aunque la edición destacada se resuelva más tarde.
function agruparEjemplar(pilas, item) {
  const clave = familia(item);
  if (!pilas.has(clave)) pilas.set(clave, []);
  const grupo = pilas.get(clave);
  const anterior = grupo[0];
  grupo.push(item);
  item.grupo = grupo;
  grupo.sort(compararVersiones);
  const principal = grupo[0];
  if (anterior) {
    const primero = item.orden < grupo.posicion ? item : anterior;
    const segundo = primero === item ? anterior : item;
    if (primero !== principal) primero.nodo.replaceWith(principal.nodo);
    else segundo.nodo.remove();
    grupo.posicion = Math.min(grupo.posicion, item.orden);
  } else grupo.posicion = item.orden;
  const { p, b, nodo, f } = principal;
  if (!anterior && !f && !item.consulta?.versiones) return;
  if (!anterior && nodo === b) return;
  let boton = nodo.querySelector(".accion-version");
  if (!boton) {
    boton = el(nodo === b ? "span" : "button", null, "accion-version");
    if (nodo !== b) boton.type = "button";
    nodo.append(boton);
  }
  if (!anterior) {
    boton.textContent = "+ Añadir versión";
    boton.setAttribute("aria-label", "Añadir otra versión de " + p.titulo);
    boton.onclick = () => otraVersion(item);
    return;
  }
  const { versiones, copias, texto } = recuento(grupo);
  const cantidad = versiones === 1 ? "×" + copias : String(versiones);
  let indicador = b.querySelector(".contador-versiones");
  if (!indicador) {
    indicador = el("span", null, "contador-versiones");
    indicador.setAttribute("aria-hidden", "true");
    b.prepend(indicador);
  }
  indicador.replaceChildren(icon("layers"), cantidad);
  if (f) {
    const distintivo = b.querySelector(".distintivo");
    distintivo.replaceChildren(
      icon(varianteCarta(p) === "especial" ? "destellos" : "layers"),
      nombreVersion(principal),
    );
  }
  const abrirGrupo = () => desplegar(grupo);
  b.onclick = abrirGrupo;
  if (nodo !== b) boton.onclick = abrirGrupo;
  for (const control of nodo === b ? [b] : [b, boton]) {
    control.setAttribute("aria-haspopup", "dialog");
    control.setAttribute("aria-label", p.titulo + " · Ver " + texto);
  }
  boton.textContent =
    versiones === 1
      ? "Ver " + copias + " copias"
      : "Ver " + versiones + " versiones";
  if (grupoAbierto === grupo && $("misVersiones").open) desplegar(grupo);
}
// Buscar en la vista ya cargada, sin volver a pedir precios ni fotos al escribir.
let buscarEnLista = () => {};
$("buscarMisCartas").oninput = () => buscarEnLista();
$("limpiarBusqueda").onclick = () => {
  $("buscarMisCartas").value = "";
  buscarEnLista();
  $("buscarMisCartas").focus();
};
function prepararBusqueda(bloques, v) {
  let pendiente = false;
  function filtrar() {
    if (v !== version) return;
    const texto = $("buscarMisCartas").value;
    const consulta = normal(texto);
    const terminos = consulta.split(" ");
    let visibles = 0,
      cargando = false;
    for (const bloque of bloques) {
      let cantidad = 0;
      if (bloque.faltan) cargando = true;
      for (const item of bloque.items) {
        if (!item.nodo.isConnected) continue;
        const grupo = item.grupo || [item];
        const mostrar =
          !consulta ||
          grupo.some((carta) => {
            carta.indice ??= indiceCarta(carta);
            return coincideCarta(carta.indice, terminos);
          });
        item.nodo.hidden = !mostrar;
        if (mostrar) {
          cantidad += grupo.length;
          visibles++;
        }
      }
      bloque.cabecera.hidden = !cantidad;
      bloque.cabecera.querySelector("span").textContent = String(cantidad);
    }
    show("limpiarBusqueda", !!texto);
    show("resultadoBusqueda", !!consulta && !!bloques.length);
    if (consulta)
      txt(
        "resultadoBusqueda",
        visibles
          ? (visibles === 1 ? "1 resultado" : visibles + " resultados") +
              " · El valor corresponde a la colección completa."
          : cargando
            ? "Buscando cartas…"
            : "No hay cartas que coincidan. Prueba otro nombre o revisa los filtros.",
      );
  }
  buscarEnLista = filtrar;
  return () => {
    if (pendiente || !$("buscarMisCartas").value) return;
    pendiente = true;
    requestAnimationFrame(() => {
      pendiente = false;
      filtrar();
    });
  };
}
function pintar() {
  ultimaVista = Date.now();
  const v = ++version;
  observador?.disconnect();
  $("lista").replaceChildren();
  if (!activo()) return;
  grupo("tipos", filtro, (key) => {
    filtro = key;
    $("juego").value = $("versionCarta").value = "";
    pintar();
  });
  show("filtros", piezas.length);
  show("vacio", !piezas.length);
  const pendientes = [];
  const filtros = filtrosColeccion();
  const grupos = organizar(piezas, filtros);
  const trabajos = new WeakMap();
  observador = new IntersectionObserver(
    (entradas, io) => {
      for (const e of entradas)
        if (e.isIntersecting && v === version) {
          io.unobserve(e.target);
          trabajos.get(e.target)?.();
        }
    },
    { rootMargin: "850px" },
  );
  const alVer = (nodo, fn) => {
    trabajos.set(nodo, fn);
    observador.observe(nodo);
  };
  const colecciones = agrupar(
    piezas.filter((p) => p.tipo === "carta"),
    juego,
  );
  const tareas = [],
    consultas = new Map();
  const bloques = [];
  const actualizarBusqueda = prepararBusqueda(bloques, v);
  for (const [nombre, filas] of grupos) {
    const cabecera = cabeceraGrupo(nombre, filas.length);
    const bloque = {
      cabecera,
      items: [],
      faltan: filas[0].tipo === "carta" ? filas.length : 0,
    };
    bloques.push(bloque);
    $("lista").append(cabecera);
    if (filas[0].tipo === "carta") {
      const todas = colecciones.get(nombre);
      const mostrar = rotuloValor(
        cabecera,
        todas.length,
        filas.length !== todas.length,
      );
      const anotar = valorColeccion();
      for (const p of todas) {
        let resolver;
        consultas.set(
          p,
          new Promise((r) => {
            resolver = r;
          }),
        );
        tareas.push(async () => {
          const resultado = await cotizacionPieza(p).catch(() => ({}));
          resolver(resultado);
          if (v !== version) return;
          mostrar(
            anotar(
              p,
              resultado.f,
              resultado.consulta?.soloPrecio ? null : resultado.dato,
            ),
          );
        });
      }
    }
    const pilas = new Map();
    for (const [orden, p] of filas.entries()) {
      const b = el("button", null, "tarjeta"),
        poster = el("span", null, "poster"),
        datos = el("span", null, "info");
      poster.classList.toggle("formato-carta", p.tipo === "carta");
      poster.classList.toggle("formato-funko", p.tipo === "funko");
      poster.append(icon(clases[tipoVisible(p)][1]));
      if (p.tipo === "funko" && p.funko && !p.conFoto) {
        leerFigura(p.funko).then((f) => {
          if (!f || !poster.isConnected) return;
          const img = imagenOficial(f);
          img.onerror = () => poster.replaceChildren(icon("box"));
          poster.replaceChildren(img);
        });
      }
      if (p.tipo === "comic") {
        poster.classList.add("formato-comic");
        if (!p.conFoto) {
          const portada = portadaComic(p.comic);
          if (portada) poster.replaceChildren(portada);
        }
      }
      const variante = varianteCarta(p);
      const exclusiva = p.tipo === "comic" && esExclusiva(p.comic);
      const especial = exclusiva || variante === "especial";
      b.classList.toggle("especial", especial);
      const distintivo = el("span", null, "distintivo");
      distintivo.append(
        icon(especial ? "destellos" : clases[tipoVisible(p)][1]),
        exclusiva ? "Exclusiva" : clases[tipoVisible(p)][0] + (variante ? " " + variante : ""),
      );
      const firma = el(
        "span",
        p.firmaExtra
          ? p.firmada
            ? "2 firmas"
            : "1 firma"
          : p.firmada
            ? "Firmada"
            : p.tipo !== "funko" && !p.firma && !p.rolFirma
              ? "Sin firmar"
              : "Por firmar",
        "estado-firma",
      );
      firma.classList.toggle("firmada", tieneFirma(p));
      firma.insertAdjacentHTML(
        "afterbegin",
        Senda.icon(tieneFirma(p) ? "check" : "pen"),
      );
      const titulo = el("strong");
      for (const parte of p.titulo.split(/(?=\()/)) {
        if (titulo.childNodes.length) titulo.append(el("wbr"));
        titulo.append(parte);
      }
      datos.append(distintivo, firma, titulo);
      if (p.tipo === "carta" && filtros.orden === "rareza")
        datos.append(
          el("small", rareza(p.rareza) || "Sin rareza", "dato-orden"),
        );
      if (
        cruces.some((r) => r.coincidencias.some((c) => c.pieza.id === p.id))
      ) {
        datos.append(el("span", "Ver en Firmas", "marca-cruce"));
      }
      for (const texto of [
        p.obra,
        p.tipo === "comic" && p.comic?.editorial,
        p.tipo === "comic" && portadaAlternativa(p.titulo) && "Portada alternativa",
        ...(p.tipo === "carta"
          ? detallesFirma(p)
          : [
              p.firma,
              ...(p.tipo === "comic" && Array.isArray(p.comic?.otrasFirmas)
                ? p.comic.otrasFirmas
                : []),
            ]),
        eventoNombre(p.evento),
        p.eventoExtra && p.eventoExtra !== p.evento
          ? "2.ª firma · " + eventoNombre(p.eventoExtra)
          : "",
      ])
        if (texto) datos.append(el("span", texto));
      b.append(poster, datos);
      b.onclick = () => abrir(p);
      const inferir = admitePrecio(p);
      if (p.swu || p.mercado || inferir) {
        const grupo = el("article", null, "con-mercado");
        const precio = el("div", "Consultando precio…", "pie-precio");
        grupo.classList.toggle("especial", especial);
        grupo.append(b, precio);
        $("lista").append(grupo);
        alVer(grupo, async () => {
          const original = () => {
            if (p.conFoto && v === version) {
              pendientes.push({ p, poster });
              cargarFotos();
            }
          };
          const { consulta, f, dato } = await consultas.get(p);
          if (v !== version || !grupo.isConnected) return;
          const portada = consulta?.imagen || f;
          if (!portada && inferir) {
            original();
            preciosPosibles(precio, consulta);
            return;
          }
          if (!portada) {
            poster.replaceChildren(el("small", "Ficha no disponible"));
            precio.textContent = "Sin conexión con el catálogo";
            return;
          }
          if (p.swu)
            distintivo.replaceChildren(
              icon(especial ? "destellos" : "layers"),
              nombreVersion({ p, f }),
            );
          if (!p.conFoto) {
            const img = imagenOficial(portada);
            respaldoOP(img);
            poster.replaceChildren(img);
          } else if (
            (!p.swu &&
              !p.mercado &&
              ((tieneFirma(p) && portada.juego !== "One Piece") ||
                consulta?.soloPrecio)) ||
            !portada.foto
          )
            original();
          else {
            const limpia = imagenOficial(portada);
            limpia.loading = "eager";
            limpia.onload = () => {
              if (v === version) poster.replaceChildren(limpia);
            };
            limpia.onerror = original;
            respaldoOP(limpia);
          }
          if (f) mostrarPrecio(precio, f, dato, variante, true);
          else preciosPosibles(precio, consulta);
        });
      } else {
        if (p.tipo === "carta")
          datos.append(
            el("span", "Vincula una edición para ver el precio", "vincular"),
          );
        $("lista").append(b);
        if (p.conFoto)
          alVer(b, () => {
            pendientes.push({ p, poster });
            cargarFotos();
          });
      }
      const item = { p, b, nodo: $("lista").lastElementChild, orden };
      bloque.items.push(item);
      if (p.tipo === "carta") {
        consultas.get(p).then((resultado) => {
          if (v !== version) return;
          Object.assign(item, resultado);
          item.indice = null;
          agruparEjemplar(pilas, item);
          bloque.faltan--;
          if (
            !bloque.faltan &&
            ["precio-asc", "precio-desc", "autor", "autor-za"].includes(
              filtros.orden,
            )
          ) {
            let previo = cabecera;
            for (const portada of ordenarPortadas(
              pilas.values(),
              filtros.orden,
            )) {
              if (previo.nextElementSibling !== portada.nodo)
                previo.after(portada.nodo);
              previo = portada.nodo;
            }
          }
          actualizarBusqueda();
        });
      }
    }
  }
  buscarEnLista();
  if (piezas.length && !$("lista").children.length)
    $("lista").append(el("p", "No hay piezas con estos filtros."));
  let siguiente = 0;
  async function valorar() {
    while (v === version && siguiente < tareas.length)
      await tareas[siguiente++]();
  }
  for (let i = 0; i < 4; i++) valorar();
  let cargando = 0;
  async function cargarFotos() {
    if (cargando >= 3) return;
    cargando++;
    while (pendientes.length && v === version) {
      const { p, poster } = pendientes.shift();
      let foto;
      try {
        foto = await pasaporte("foto", { id: p.id });
        if (v !== version) return;
        if (foto) {
          const img = el("img");
          if (p.tipo === "carta")
            img.onload = () => {
              img.onload = null;
              const recorte = sinMargenes(img);
              if (recorte !== img)
                img.src = recorte.toDataURL("image/jpeg", 0.9);
            };
          img.src = foto;
          img.alt = "";
          poster.replaceChildren(img);
        }
      } catch (e) {
        if (v === version && e.code === "42501") {
          limpiar();
          perfil = { plan: "gratis" };
          cabecera();
          return;
        }
        if (v === version)
          poster.replaceChildren(el("small", "Foto no disponible"));
      }
    }
    cargando--;
  }
}
for (const id of ["estado", "autor", "versionCarta", "orden"])
  $(id).onchange = pintar;
$("juego").onchange = () => {
  $("autor").value = "";
  pintar();
};
let lectorActivo, tipoManual, tipoInicial, originalFoto;
const sugeridos = new Set();
let oficial = null,
  referenciaSWU = null,
  referenciaMercado = null;
const accionesCarta = {
  actual: () => oficial,
  enColeccion: (f) => piezas.some((p) => (p.swu || p.mercado) === f.ref),
  titulo: () => campo("pieza", "titulo").value.trim(),
  seleccionar(f) {
    if (tipo !== "carta" || !$("editor").open || ocupado || leyendo) return;
    if (opcionesFicha.some((opcion) => opcion.ref === f.ref)) {
      aplicarVariante(f);
      return;
    }
    tipoManual = true;
    if (!edicion && !hayAutografo()) {
      fotoNueva = null;
      originalFoto = null;
    }
    borrarSugerencias();
    for (const [k, v] of Object.entries({
      titulo: f.titulo,
      obra: (f.juego || "Star Wars") + " · " + f.coleccion,
      autor: f.firma,
    })) {
      campo("pieza", k).value = (v || "").slice(0, 100);
      sugeridos.add(k);
    }
    campo("pieza", "variante").value = f.normal ? "normal" : "especial";
    campo("pieza", "rareza").value = rareza(f.rareza);
    mostrarOficial(f);
  },
};
const selector = selectorSWU(accionesCarta);
let opcionesFicha = [];
function aplicarVariante(f) {
  if (tipo !== "carta" || !$("editor").open || ocupado || leyendo) return;
  if (
    extrasFicha.size &&
    !confirm(
      "Si cambias esta carta, se descartarán las versiones marcadas sin guardar. ¿Continuar?",
    )
  )
    return;
  const previa = { firmada: campo("pieza", "firmada").checked };
  for (const k of ["rolFirma", "firma", "autor"])
    previa[k] = campo("pieza", k).value.trim();
  tipoManual = true;
  const enfocar = $("listaVariantes").open;
  const datos = datosVariante(f, previa);
  for (const [k, v] of Object.entries(datos)) campo("pieza", k).value = v;
  campo("pieza", "rareza").value = rareza(f.rareza);
  mostrarOficial(f, enfocar);
  $("pieza").querySelector(".fotos").scrollIntoView({ block: "nearest" });
}
function textoVariante(f) {
  const texto = el("span");
  texto.append(el("b", rotuloVariante(f)), el("small", f.coleccion));
  return texto;
}
// Recuperar también impresiones antiguas identificadas por título y expansión,
// siempre que el catálogo resuelva una única referencia.
async function referenciasGuardadas(lista, actual, id) {
  const ocupadas = new Set();
  const antiguas = [];
  for (const p of lista) {
    if (p.tipo !== "carta" || p.id === id) continue;
    if (p.swu || p.mercado) ocupadas.add(p.swu || p.mercado);
    else if (
      actual?.grupo &&
      juego(p) === "Star Wars Unlimited" &&
      tituloCoincide(p.titulo, actual.titulo)
    )
      antiguas.push(p);
  }
  if (antiguas.length) {
    const [indice, artistas] = await Promise.all([
      cargarSWU(),
      cargarArtistas(),
    ]);
    if (indice)
      for (const p of antiguas) {
        const f = catalogoSWU(p, indice, artistas?.sets).f;
        if (f?.grupo === actual.grupo) ocupadas.add(f.ref);
      }
  }
  return ocupadas;
}
let guardadasFicha = new Set();
let principalFicha = null;
const extrasFicha = new Map();
function reiniciarVariantes() {
  principalFicha = null;
  extrasFicha.clear();
  txt("guardar", edicion ? "Guardar cambios" : "Guardar pieza");
}
function rotularSeleccion() {
  const n = extrasFicha.size;
  const cambiar = $("corregirVariante").getAttribute("aria-pressed") === "true";
  txt(
    "guardar",
    n
      ? edicion
        ? "Guardar cambios (+" + n + ")"
        : "Guardar " + (n + 1) + " versiones"
      : edicion
        ? "Guardar cambios"
        : "Guardar pieza",
  );
  txt(
    "ayudaVariante",
    !principalFicha
      ? "Elige primero tu versión y luego podrás marcar las demás."
      : cambiar
        ? "Elige la versión correcta de este ejemplar."
        : n
          ? (n === 1 ? "Añadirás 1 versión" : "Añadirás " + n + " versiones") +
            " sin firmar. La foto y las firmas se quedan en la carta actual."
          : "Marca todas las versiones que tengas y guarda una sola vez.",
  );
}
function mostrarVariantes(cambiar) {
  $("misVariantes").setAttribute("aria-pressed", String(!cambiar));
  $("corregirVariante").setAttribute("aria-pressed", String(cambiar));
  show("modoVariantes", !!principalFicha);
  const lista = $("opcionesVariantes");
  lista.replaceChildren();

  for (const opcion of opcionesFicha) {
    const fila = el(cambiar ? "button" : "label");
    const actual = principalFicha?.ref === opcion.ref;
    const guardada = guardadasFicha.has(opcion.ref);
    if (opcion.foto) {
      const miniatura = imagenOficial(opcion);
      miniatura.alt = "";
      miniatura.onerror = () => miniatura.remove();
      fila.append(miniatura);
    }
    const texto = textoVariante(opcion);
    fila.append(texto);
    if (cambiar) {
      fila.type = "button";
      fila.setAttribute("aria-pressed", String(actual));
      if (actual) fila.insertAdjacentHTML("beforeend", Senda.icon("check"));
      fila.onclick = () => aplicarVariante(opcion);
    } else {
      const casilla = el("input");
      casilla.type = "checkbox";
      casilla.value = opcion.ref;
      casilla.disabled = actual || guardada;
      casilla.checked = casilla.disabled || extrasFicha.has(opcion.ref);
      if (casilla.disabled)
        texto.append(el("em", actual ? "Esta carta" : "Ya en tu colección"));
      casilla.onchange = () => {
        if (ocupado || leyendo) {
          casilla.checked = extrasFicha.has(opcion.ref);
          return;
        }
        if (casilla.checked) extrasFicha.set(opcion.ref, opcion);
        else extrasFicha.delete(opcion.ref);
        rotularSeleccion();
      };
      fila.append(casilla);
    }
    lista.append(fila);
  }
  rotularSeleccion();
}
$("misVariantes").onclick = () => mostrarVariantes(false);
$("corregirVariante").onclick = () => mostrarVariantes(true);
async function prepararVariantes(f, consulta, turno, enfocar) {
  const opciones = await variantesDe(f, consulta).catch(() => []);
  if (
    turno !== revisionPrecio ||
    !$("editor").open ||
    tipo !== "carta" ||
    opciones.length < 2
  )
    return;
  const guardadas = await referenciasGuardadas(piezas, f, edicion?.id);
  if (turno !== revisionPrecio || !$("editor").open || tipo !== "carta") return;
  guardadasFicha = guardadas;
  opcionesFicha = opciones;
  const coincide =
    f && f.normal === (campo("pieza", "variante").value === "normal");
  const actual = coincide && !consulta?.soloPrecio ? f : null;
  $("varianteActual").replaceChildren(
    actual ? textoVariante(actual) : el("b", "Elige la variante"),
  );
  if (principalFicha?.ref !== actual?.ref) reiniciarVariantes();
  principalFicha = actual;
  mostrarVariantes(!actual);
  if (oficial) txt("versionesSWU", "Comparar imágenes de las variantes");
  show("variantesFicha");
  show("varianteCarta", false);
  if (enfocar)
    $("listaVariantes").querySelector("summary").focus({ preventScroll: true });
}
$("listaVariantes").onkeydown = (e) => {
  if (e.key !== "Escape" || !$("listaVariantes").open) return;
  e.preventDefault();
  $("listaVariantes").open = false;
  $("listaVariantes").querySelector("summary").focus();
};
$("listaVariantes").ontoggle = () => {
  if ($("listaVariantes").open)
    $("listaVariantes").scrollIntoView({ block: "nearest" });
};
$("verOriginal").onclick = async () => {
  const f = oficial;
  if (!f || (!fotoNueva && !edicion?.conFoto)) return;
  const propia = $("foto").src === f.foto || $("foto").hidden;
  const src = propia
    ? fotoNueva ||
      (await pasaporte("foto", { id: edicion.id }).catch(() => null))
    : f.foto;
  if (oficial !== f || !$("editor").open) return;
  if (!src) return aviso("No se pudo abrir la imagen.", true);
  $("foto").classList.toggle("base-swu", !propia && !!f.base);
  $("foto").src = src;
  show("foto");
  txt("verOriginal", propia ? "Ver catálogo" : "Ver mi foto");
};
function mostrarOficial(f, enfocar = false) {
  previsualizar(f.foto);
  $("foto").classList.toggle("base-swu", !!f.base);
  oficial = f;
  referenciaSWU = f.juego ? null : f.ref;
  referenciaMercado = f.juego ? f.ref : null;
  txt("origenSWU", f.juego ? "Ver ficha" : "Ficha oficial");
  $("origenSWU").insertAdjacentHTML("beforeend", Senda.icon("external"));
  if (!f.juego)
    cargarPrecios().then((d) => {
      if (oficial === f && !campo("pieza", "rareza").value)
        campo("pieza", "rareza").value = rareza(d?.swu[f.ref]?.[3]);
    });
  txt(
    "versionesSWU",
    f.juego
      ? "Ver versiones de " + f.juego
      : "Ver versiones de Star Wars Unlimited",
  );
  precioEditor({}, enfocar);
  $("origenSWU").href = f.enlace;
  show("fuenteSWU");
  show("ampliarSWU", !!f.foto);
  show("quitar");
  txt("quitar", "Quitar referencia");
  for (const k of ["ajustar", "leerTitulo", "releer"]) show(k, false);
  const info =
    f.codigo +
    " · " +
    f.version +
    " · " +
    (f.firma || "Ilustrador sin confirmar");
  $("foto").onerror = () => {
    if (oficial === f) {
      show("foto", false);
      txt("estadoFoto", info + ". No se pudo cargar la imagen oficial.");
    }
  };
  respaldoOP($("foto"));
  const propia = !!fotoNueva || (fotoNueva === undefined && edicion?.conFoto);
  show("verOriginal", !!propia);
  txt("verOriginal", "Ver mi foto");
  txt(
    "estadoFoto",
    info +
      (propia && (edicion || hayAutografo())
        ? ". Se conserva tu foto."
        : ". Solo se guarda la referencia."),
  );
}
// Reutilizar la descarga de la miniatura, sin enviar la foto al mercado.
async function identificarPrecio(src, ids) {
  if (!src) return null;
  try {
    const img = new Image();
    img.src = src;
    const [vision] = await Promise.all([
      import("./ilustraciones.mjs?v=37"),
      img.decode(),
    ]);
    return await vision.codigoPorArte(sinMargenes(img), ids);
  } catch {
    return null;
  }
}
function preciosPosibles(destino, consulta) {
  if (!consulta?.posibles?.length) {
    destino.textContent = avisoPrecio(consulta);
    return;
  }
  destino.replaceChildren(el("small", "Compara el código al pie"));
  for (const f of consulta.posibles) {
    const r = resumen(f.precio);
    const link = el("a", null, "oferta");
    link.href = f.precio.enlace;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    link.title = f.precio.fuente + " · " + r.detalle;
    link.append(el("span", f.codigo), el("b", r.euros || r.valor));
    destino.append(link);
  }
  destino.append(el("small", "Precios orientativos · TCGplayer"));
}
function avisoPrecio(consulta) {
  if (!consulta) return "Sin conexión con el catálogo";
  return consulta.versiones
    ? "Elige la edición para ver el precio"
    : "Comprueba el título o vincula la edición";
}
let sugerenciaCatalogo = null,
  codigoLeido = null;
function ocultarCatalogo() {
  sugerenciaCatalogo = null;
  const img = $("fotoCatalogo");
  img.onload = img.onerror = null;
  img.removeAttribute("src");
  show("fotoCatalogo", false);
  show("vistaCatalogo", false);
}
function presentarCatalogo(f, turno) {
  const conFoto = $("foto").hasAttribute("src");
  if (
    !f.foto ||
    (!conFoto && !codigoLeido) ||
    (hayAutografo() && f.juego !== "One Piece")
  )
    return;
  const img = $("fotoCatalogo");
  img.onload = () => {
    if (turno !== revisionPrecio || !$("editor").open) return;
    sugerenciaCatalogo = f.ref ? f : null;
    show("fotoCatalogo");
    show("vistaCatalogo");
    show("compararFoto", conFoto);
    txt("compararFoto", "Ver mi foto");
    txt(
      "infoCatalogo",
      !conFoto
        ? "Imagen de catálogo"
        : edicion || !f.ref || hayAutografo()
          ? "Imagen de catálogo · Se conserva tu foto."
          : "Imagen de catálogo · Se guardará solo la referencia.",
    );
  };
  img.onerror = () => {
    if (turno === revisionPrecio) ocultarCatalogo();
  };
  img.alt = f.titulo + " · " + f.codigo;
  img.classList.toggle("base-swu", !!f.base);
  img.src = f.foto;
  respaldoOP(img);
}
$("compararFoto").onclick = () => {
  const ver = $("fotoCatalogo").hidden;
  show("fotoCatalogo", ver);
  txt("compararFoto", ver ? "Ver mi foto" : "Ver catálogo");
};
function hayAutografo() {
  return (
    campo("pieza", "firmada").checked || campo("pieza", "conExtra").checked
  );
}
function actualizarFirmas() {
  txt(
    "nombreFirma",
    tipo === "carta" ? "Nombre de quien firma" : "¿De quién quieres la firma?",
  );
  show("camposExtra", tipo === "carta" && campo("pieza", "conExtra").checked);
}
for (const extra of [false, true]) {
  const selectorRol = campo("pieza", extra ? "rolExtra" : "rolFirma");
  const campoNombre = campo("pieza", extra ? "firmaExtra" : "firma");
  selectorRol.add(new Option("Sin indicar", ""));
  for (const [k, v] of Object.entries(rolesFirma))
    selectorRol.add(new Option(v, k));
  selectorRol.onchange = () => {
    const ilustrador = campo("pieza", "autor").value.trim();
    if (selectorRol.value === "ilustrador" && ilustrador)
      campoNombre.value = ilustrador;
    else if (campoNombre.value.trim() === ilustrador) campoNombre.value = "";
    if (!extra) {
      sugeridos.delete("firma");
    }
    programarPrecio();
  };
}
campo("pieza", "conExtra").onchange = () => {
  actualizarFirmas();
  precioEditor();
};
campo("pieza", "firmada").addEventListener("change", precioEditor);
let revisionPrecio = 0,
  demoraPrecio;
function cancelarPrecio() {
  revisionPrecio++;
  ocultarCatalogo();
  clearTimeout(demoraPrecio);
  show("precioFicha", false);
  opcionesFicha = [];
  $("listaVariantes").open = false;
  $("opcionesVariantes").replaceChildren();
  show("variantesFicha", false);
  show("varianteCarta", tipo === "carta");
  show("versionesSWU", tipo === "carta");
}
async function precioEditor(datos = {}, enfocar = false) {
  cancelarPrecio();
  const turno = revisionPrecio;
  const pieza = { tipo };
  for (const k of ["titulo", "obra", "autor", "firma", "variante", "rolFirma"])
    pieza[k] = campo("pieza", k).value.trim();
  if (!pieza.autor) pieza.autor = null;
  if (
    codigoLeido &&
    tituloCoincide(pieza.titulo, codigoLeido.titulo) &&
    pieza.obra === codigoLeido.obra
  )
    pieza.codigo = codigoLeido.codigo;
  if (datos.titulo && tituloCoincide(pieza.titulo, datos.titulo)) {
    pieza.sub = datos.sub;
    pieza.codigo = datos.codigo;
  }
  if (!oficial && !admitePrecio(pieza)) return;
  show("versionesSWU", !!oficial);
  show("precioFicha");
  txt("precioFicha", "Consultando precio…");
  const consulta = oficial
    ? null
    : await cotizarFoto(pieza, (ids) =>
        identificarPrecio($("foto").getAttribute("src"), ids),
      ).catch(() => null);
  if (turno !== revisionPrecio) return;
  const f = oficial || consulta?.f;
  prepararVariantes(f, consulta, turno, enfocar);
  if (consulta?.imagen) presentarCatalogo(consulta.imagen, turno);
  if (f) {
    if (!oficial && !consulta.soloPrecio) {
      presentarCatalogo(f, turno);
      if (f.rareza && !campo("pieza", "rareza").value) {
        campo("pieza", "rareza").value = rareza(f.rareza);
        sugeridos.add("rareza");
      }
    }
    const dato = f.juego ? f.precio : precioSWU(f, await cargarPrecios());
    if (turno !== revisionPrecio) return;
    mostrarPrecio($("precioFicha"), f, dato, pieza.variante, !oficial);
  } else preciosPosibles($("precioFicha"), consulta);
  if (consulta?.versiones) {
    const boton = el(
      "button",
      f ? "Cambiar versión" : "Ver versiones de " + juego(pieza),
      "enlace",
    );
    boton.type = "button";
    boton.onclick = async () => {
      boton.disabled = true;
      const opciones = await consulta.versiones().catch(() => []);
      if (turno !== revisionPrecio || !$("editor").open) return;
      boton.disabled = false;
      if (opciones.length) selector.mostrar(opciones);
      else
        txt(
          "estadoFoto",
          "No se pudieron cargar las versiones. Prueba con el enlace de la carta.",
        );
    };
    $("precioFicha").append(boton);
    if (
      !f &&
      datos.obra?.startsWith("Star Wars") &&
      !datos.codigo &&
      (datos.opciones?.length || datos.ilustracion || datos.sub)
    )
      boton.click();
  }
}
function programarPrecio(datos) {
  if (oficial) return;
  if (["titulo", "obra", "autor"].includes(datos?.target?.name)) {
    if (sugeridos.delete("rareza")) campo("pieza", "rareza").value = "";
    codigoLeido = null;
    reiniciarVariantes();
  }
  cancelarPrecio();
  demoraPrecio = setTimeout(() => precioEditor(datos), datos?.titulo ? 0 : 400);
}
for (const k of ["titulo", "obra", "autor", "firma"])
  campo("pieza", k).addEventListener("input", programarPrecio);
campo("pieza", "variante").addEventListener("change", precioEditor);
const ayudaFoto = $("estadoFoto").textContent.trim();
for (const n of ["titulo", "obra", "firma", "autor", "rareza"])
  campo("pieza", n).addEventListener("input", () => sugeridos.delete(n));
function limpiarMetadatosSugeridos() {
  for (const n of ["obra", "firma", "autor", "rareza"]) {
    if (sugeridos.delete(n)) campo("pieza", n).value = "";
  }
}
function borrarSugerencias() {
  ocultarEdiciones();
  show("usarTitulo", false);
  show("usarMarca", false);
  for (const n of sugeridos) campo("pieza", n).value = edicion?.[n] || "";
  sugeridos.clear();
  if (!tipoManual) categoria(tipoInicial);
}
function provisional() {
  if (tipo === "carta") return "Carta · Sin identificar";
  const ahora = new Date();
  return (
    "Pieza · " +
    ahora.toLocaleDateString("es-ES") +
    " · " +
    ahora.toLocaleTimeString("es-ES")
  );
}
function provisionalAnterior(titulo) {
  return /^Pieza · [0-9]/.test(titulo) || titulo === "Carta · Sin identificar";
}
let intento = 0;
function ocultarEdiciones() {
  show("elegirEdicion", false);
  $("edicionesCarta").replaceChildren();
}
function cerrarBusqueda() {
  ocultarEdiciones();
  intento++;
  $("buscarCarta").open = false;
  $("textoCarta").value = "";
  $("resultadosCarta").replaceChildren();
  txt("avisoCarta", "");
}
$("textoCarta").onkeydown = (e) => {
  if (e.key === "Enter") e.preventDefault();
};
$("textoCarta").oninput = async () => {
  const q = $("textoCarta").value.trim(),
    actual = ++intento;
  $("resultadosCarta").replaceChildren();
  if (q.length < 3) {
    txt("avisoCarta", "Escribe al menos tres caracteres.");
    return;
  }
  txt("avisoCarta", "Buscando en el catálogo…");
  await new Promise((resolve) => setTimeout(resolve, 160));
  if (actual !== intento) return;
  const [datos, magic] = await Promise.all([cargarArtistas(), cargarMagic()]);
  if (actual !== intento) return;
  const opciones = [
    ...buscarMagic(q, magic, campo("pieza", "titulo").value),
    ...sugerencias(q, datos).map((f) => ({
      ...f,
      coleccion: datos.sets?.[f.codigo.split(/[- ]/)[0]],
    })),
  ];
  txt(
    "avisoCarta",
    !datos && !magic
      ? "Catálogo no disponible. Vuelve a intentarlo."
      : opciones.length
        ? opciones.length > 12 && /\d{4}/.test(q)
          ? "Ese número se repite. Añade el código de la colección o elige una edición."
          : "Elige la referencia para completar la ficha."
        : "No he encontrado ese nombre o código.",
  );
  botonesEdicion("resultadosCarta", opciones);
};
function botonesEdicion(destino, opciones) {
  $(destino).replaceChildren();
  for (const f of opciones) {
    const btn = el("button");
    btn.type = "button";
    btn.append(
      el("strong", f.titulo),
      el(
        "small",
        [f.codigo, f.coleccion, f.sub, f.firma || "Sin crédito verificado"]
          .filter(Boolean)
          .join(" · "),
      ),
    );
    btn.onclick = () => {
      if (leyendo || ocupado) return;
      tipoManual = true;
      cerrarBusqueda();
      if (destino === "edicionesCarta") limpiarMetadatosSugeridos();
      else borrarSugerencias();
      // Una elección explícita sustituye los datos de la lectura fallida.
      if (oficial || referenciaSWU || referenciaMercado) previsualizar(null);
      for (const k of ["titulo", "obra", "autor", "rareza"])
        campo("pieza", k).value = "";
      completar(f);
    };
    $(destino).append(btn);
  }
}
function completar(datos = {}) {
  ocultarEdiciones();
  if (
    datos.coleccion &&
    datos.obra &&
    (datos.obra + " · " + datos.coleccion).length <= 100
  ) {
    const obra = campo("pieza", "obra");
    if (
      normal(obra.value) === normal(datos.obra) ||
      (datos.obra === "Magic: The Gathering" && normal(obra.value) === "magic")
    )
      obra.value = "";
    datos = { ...datos, obra: datos.obra + " · " + datos.coleccion };
  }
  show("usarTitulo", false);
  show("usarMarca", false);
  if (datos.tipo && !tipoManual) categoria(datos.tipo);
  const titulo = campo("pieza", "titulo");
  if (
    datos.catalogo &&
    tituloCoincide(titulo.value, datos.titulo) &&
    /\s+[-–—]\s*$/.test(titulo.value)
  )
    titulo.value = datos.titulo;
  // Reparar lecturas anteriores sin reemplazar un nombre personalizado.
  if (
    edicion &&
    titulo.value === edicion.titulo &&
    datos.titulo &&
    (personaje(titulo.value) === datos.titulo ||
      (datos.tipo === "carta" &&
        porSubtitulo(titulo.value)?.[0] === datos.titulo) ||
      (datos.sub && tituloCoincide(titulo.value, datos.sub)) ||
      provisionalAnterior(titulo.value))
  )
    titulo.value = "";
  const automatico = !titulo.value.trim();
  if (
    !automatico &&
    datos.titulo &&
    normal(datos.titulo) !== normal(titulo.value)
  ) {
    txt("usarTitulo", "Usar «" + datos.titulo + "»");
    show("usarTitulo");
    $("usarTitulo").onclick = () => {
      titulo.value = datos.titulo;
      titulo.dispatchEvent(new Event("input"));
      show("usarTitulo", false);
      if (datos.catalogo) completar(datos);
    };
  }
  // En las fichas del catálogo «firma» es el crédito de arte. En el
  // pasaporte la persona que firma solo se elige de forma explícita.
  const campos =
    tipo !== "funko" ? ["titulo", "obra"] : ["titulo", "obra", "firma"];
  for (const n of campos) {
    const c = campo("pieza", n);
    if (c.value.trim()) continue;
    const valor = datos[n] || (n === "titulo" ? provisional() : "");
    if (valor) {
      c.value = valor;
      sugeridos.add(n);
    }
  }
  if (
    tipo === "carta" &&
    datos.firma &&
    (datos.catalogo || datos.ilustracion) &&
    tituloCoincide(titulo.value, datos.titulo) &&
    !campo("pieza", "autor").value.trim()
  ) {
    campo("pieza", "autor").value = datos.firma.slice(0, 100);
    sugeridos.add("autor");
  }
  let mensaje =
    "Foto lista. Al guardar buscaremos coincidencias con los invitados.";
  if (datos.tipo === "comic" && datos.ilustracion)
    mensaje =
      "Portada reconocida. Comprueba la edición con el ISBN si lo tienes.";
  else if (datos.tipo === "carta" && (datos.catalogo || datos.ilustracion)) {
    const juego =
      datos.obra === "Star Wars" ? "Star Wars: Unlimited" : datos.obra;
    mensaje = datos.firma
      ? juego + " · Ilustración de " + datos.firma + "."
      : juego +
        " · Carta identificada. No he podido verificar el ilustrador de esta versión.";
  } else if (!datos.titulo && automatico)
    mensaje =
      tipo === "carta"
        ? "No he reconocido la carta. Ajusta el encuadre o busca el código. Puedes guardarla y volver a leerla después."
        : "Nombre provisional. Puedes guardar ya o probar otra foto.";
  if (datos.marcaLateral && !datos.firma) {
    mensaje =
      "One Piece · Se lee «" +
      datos.marcaLateral +
      "» en el lateral. No he podido confirmar si es el ilustrador.";
    if (!campo("pieza", "autor").value.trim()) {
      txt("usarMarca", "Usar «" + datos.marcaLateral + "» como ilustrador");
      show("usarMarca");
      $("usarMarca").onclick = () => {
        const c = campo("pieza", "autor");
        if (!c.value.trim()) {
          c.value = datos.marcaLateral;
          sugeridos.add("autor");
          programarPrecio();
        }
        show("usarMarca", false);
      };
    }
  }
  if (datos.opciones?.length) {
    mensaje = "He encontrado varias ediciones de esta carta.";
    botonesEdicion("edicionesCarta", datos.opciones);
    show("elegirEdicion");
  }
  if (
    tipo === "carta" &&
    datos.codigo &&
    tituloCoincide(titulo.value, datos.titulo)
  )
    codigoLeido = {
      codigo: datos.codigo,
      titulo: datos.titulo,
      obra: campo("pieza", "obra").value.trim(),
    };
  txt("estadoFoto", mensaje);
  programarPrecio(datos);
}
$("porTitulo").onclick = async () => {
  if (leyendo || ocupado) return;
  const titulo = campo("pieza", "titulo").value.trim();
  if (!titulo || provisionalAnterior(titulo)) {
    txt("estadoFoto", "Añade una foto o indica el título de la carta.");
    return;
  }
  const id = editorId;
  const filas = [0.1, 0.88].map((y) => ({ text: titulo, y, confidence: 100 }));
  bloquearFoto(true);
  try {
    txt("estadoFoto", "Comprobando título y ediciones…");
    const [d, m] = await Promise.all([cargarArtistas(), cargarMagic()]);
    if (id !== editorId) return;
    if (titulo !== campo("pieza", "titulo").value.trim()) {
      txt(
        "estadoFoto",
        "El título ha cambiado. Vuelve a pulsar «Completar por título».",
      );
      return;
    }
    const ficha =
      conEdicion(porTitulo(filas, d) || reconocerEdicion(filas, d), d) ||
      reconocerMagic(filas, m, true);
    if (ficha) {
      limpiarMetadatosSugeridos();
      completar(ficha);
    } else
      txt(
        "estadoFoto",
        "No he encontrado ese título. Prueba a buscar por código.",
      );
  } finally {
    if (id === editorId) bloquearFoto(false);
  }
};
function pararLectura() {
  lectorActivo?.abort();
  lectorActivo = null;
  show("omitirLectura", false);
}
$("omitirLectura").onclick = () => pararLectura();
async function reconocer(
  lienzo,
  id,
  guiada = false,
  soloTitulo = false,
  imagenBarras = lienzo,
) {
  const control = new AbortController();
  lectorActivo = control;
  const { signal } = control;
  const plazo = setTimeout(
    () => control.abort(new DOMException("Tiempo agotado", "TimeoutError")),
    35000,
  );
  if (tipo === "carta") $("urlSWU").disabled = false;
  show("omitirLectura");
  txt("estadoFoto", "Identificando la pieza en tu dispositivo…");
  try {
    const cancelada = new Promise((_, rechazar) =>
      signal.addEventListener("abort", () => rechazar(signal.reason), {
        once: true,
      }),
    );
    if (tipo === "comic") comics.cerrar();
    // Si en la foto se ve el código de barras de la contraportada, el ISBN
    // identifica el tomo con exactitud y no hace falta adivinar por la portada.
    if (tipo === "funko" || (tipo === "comic" && !soloTitulo)) {
      const codigo = await Promise.race([
        decodificar(tipo === "comic" ? imagenBarras : lienzo, false, {
          tipo,
          signal,
          presupuesto: tipo === "comic" ? 2800 : 4000,
        }).catch(() => ""),
        cancelada,
      ]);
      if (signal.aborted || id !== editorId) return;
      if (tipoCodigo(codigo) === tipo) {
        txt(
          "estadoFoto",
          tipo === "comic"
            ? "Código detectado. Buscando la edición…"
            : "Buscando en el catálogo de Funko…",
        );
        const ficha = await buscarCodigo(codigo, tipo, signal).catch(
          () => null,
        );
        if (signal.aborted || id !== editorId) return;
        if (!ficha && tipo === "comic") {
          ponerComic({ codigo, opciones: [] });
          return;
        }
        if (ficha) {
          if (tipo === "comic") {
            ponerComic(ficha);
            return;
          }
          completar(ficha);
          txt("estadoFoto", codigo + " · " + ficha.fuente);
          return;
        }
      }
    }
    if (!soloTitulo && (tipo === "carta" || tipo === "comic")) {
      if (tipo === "carta") lienzo = sinMargenes(lienzo);
      const visual = await Promise.race([
        import("./ilustraciones.mjs?v=37")
          .then((m) =>
            m.identificar(lienzo, signal, tipoManual ? tipo : "auto"),
          )
          .catch(() => null),
        cancelada,
      ]);
      if (signal.aborted || id !== editorId) return;
      if (visual) {
        if (visual.isbn) {
          if (tipo !== "comic") categoria("comic");
          const ficha = porCodigoComic(visual.isbn);
          if (ficha) {
            ponerComic(ficha, false, true);
            return;
          }
        }
        const datos = visual.tipo === "carta" ? await cargarArtistas() : null;
        if (id !== editorId || signal.aborted) return;
        let ficha = conEdicion(visual, datos);
        if (
          ficha.obra === "Star Wars" &&
          !ficha.coleccion &&
          ficha.opciones?.length
        ) {
          txt("estadoFoto", "Comprobando la colección al pie de la carta…");
          const lineas = await Promise.race([
            leer(lienzo, signal, () => {}, "pieSW").catch(() => []),
            cancelada.catch(() => []),
          ]);
          if (id !== editorId || lectorActivo !== control) return;
          ficha = conEdicion(visual, datos, lineas);
        }
        completar(ficha);
        return;
      }
    }
    const catalogo =
      tipo === "carta" && !soloTitulo
        ? Promise.all([cargarCartas(), cargarArtistas()])
        : null;
    txt("estadoFoto", "Leyendo el texto en tu dispositivo…");
    const lineas = await Promise.race([
      leer(
        lienzo,
        signal,
        (n) => txt("estadoFoto", "Leyendo la foto… " + n + " %"),
        soloTitulo
          ? "titulo"
          : guiada
            ? tipo
            : tipo === "comic"
              ? "portada"
              : tipo === "carta"
                ? "coleccion"
                : "",
      ),
      cancelada,
    ]);
    if (id !== editorId || signal.aborted) return;
    if (tipo === "comic") {
      const codigo = !soloTitulo && codigoComicEnTexto(lineas);
      if (codigo) {
        const f = await buscarCodigo(codigo, tipo, signal).catch(() => null);
        if (id !== editorId || signal.aborted) return;
        if (f) {
          ponerComic(f);
          return;
        }
      }
      const opciones = porPortada(lineas);
      if (opciones.length) {
        const q = opciones[0].titulo.split(/\s*(?:nº|Vol\.|#)/i)[0].trim();
        comics.ofrecer(
          opciones,
          q,
          "He encontrado posibles ediciones. Elige la portada de tu ejemplar.",
        );
        txt(
          "estadoFoto",
          "Comprueba el tomo y la editorial en los resultados.",
        );
        return;
      }
    }
    if (soloTitulo) {
      const leido = extraer(lineas, [], "comic");
      if (!leido.titulo) {
        txt(
          "estadoFoto",
          "No he distinguido el título. Se conserva la foto y los datos.",
        );
        return;
      }
      const campoTitulo = campo("pieza", "titulo");
      if (sugeridos.has("titulo") || provisionalAnterior(campoTitulo.value))
        campoTitulo.value = "";
      if (tipo === "carta") {
        const referencias = await cargarArtistas();
        if (id !== editorId || signal.aborted) return;
        const filas = lineas.flatMap((l) => [
          { ...l, y: 0.1 },
          { ...l, y: 0.88 },
        ]);
        const ficha =
          conEdicion(
            porTitulo(filas, referencias) ||
              reconocerEdicion(filas, referencias),
            referencias,
          ) || reconocerMagic(filas, await cargarMagic(), true);
        if (id !== editorId || signal.aborted) return;
        if (ficha) {
          completar(ficha);
          return;
        }
      }
      completar({ ...leido, tipo, firma: "" });
      txt("estadoFoto", "Título leído. Se conserva la foto completa.");
      return;
    }
    if (catalogo) {
      const [filas, ediciones] = await Promise.race([catalogo, cancelada]);
      if (id !== editorId || signal.aborted) return;
      const otras = lineas.filter((l) => !l.zonaMagic && !l.lateral);
      const porNombre = porTitulo(otras, ediciones);
      const previa =
        reconocerEdicion(
          lineas.filter((l) => !l.zonaMagic),
          ediciones,
        ) || reconocerCarta(otras, filas);
      let ficha =
        porNombre &&
        (!previa || !tituloCoincide(previa.titulo, porNombre.titulo))
          ? porNombre
          : previa;
      if (ficha) ficha = conEdicion(ficha, ediciones, otras);
      else if (
        lineas.some(
          (l) =>
            (l.y < 0.25 && l.confidence >= 40) ||
            l.zonaMagic === "credito" ||
            l.zonaMagic === "numero",
        )
      ) {
        const magic = await Promise.race([cargarMagic(), cancelada]);
        if (id !== editorId || signal.aborted) return;
        ficha = reconocerMagic(lineas, magic);
      }
      if (ficha) {
        if (
          !ficha.firma &&
          ficha.obra !== "One Piece" &&
          !ficha.opciones?.length
        )
          ficha.firma = extraer(lineas, [], "carta").firma;
        completar(ficha);
        return;
      }
    }
    if (tipo === "funko" && id === editorId && !signal.aborted) {
      const codigo = codigoEnTexto(lineas);
      if (codigo) {
        const ficha = await buscarCodigo(codigo, tipo, signal).catch(
          () => null,
        );
        if (signal.aborted || id !== editorId) return;
        if (ficha) {
          completar(ficha);
          return;
        }
      }
    }
    if (id === editorId && !signal.aborted) {
      const leido = extraer(
        lineas,
        cruces.map((r) => r.persona),
        tipoManual ? tipo : "",
      );
      completar(leido);
      if (tipo === "comic" && !comics.datos()?.creditos?.length) {
        txt(
          "estadoFoto",
          leido.titulo
            ? "Título provisional. Busca la edición por título o escanea el código."
            : "No he identificado la portada. Prueba el buscador o escanea el código.",
        );
        if (leido.titulo)
          comics.ofrecer(
            [],
            leido.titulo,
            "Revisa el texto y pulsa «Buscar en internet» para ver ediciones.",
          );
      }
    }
  } catch {
    if (id === editorId && (lectorActivo === control || !lectorActivo)) {
      if (!soloTitulo) completar();
      txt(
        "estadoFoto",
        signal.reason?.name === "TimeoutError"
          ? "La lectura ha tardado demasiado. Puedes guardar la foto o reintentar."
          : signal.aborted
            ? "Lectura detenida. Puedes guardar la foto."
            : "No se pudo completar la lectura. Puedes reintentar sin cambiar la foto.",
      );
    }
  } finally {
    clearTimeout(plazo);
    if (lectorActivo === control) pararLectura();
  }
}
let tituloBarras = "",
  obraBarras = "";
const obraPieza = campo("pieza", "obra");
obraPieza.addEventListener("input", () => {
  obraBarras = "";
});
campo("pieza", "autor").addEventListener("input", () => {
  show("usarMarca", false);
});
function limpiarBarras() {
  const titulo = campo("pieza", "titulo");
  if (tituloBarras && titulo.value === tituloBarras)
    titulo.value = edicion?.titulo || "";
  tituloBarras = "";
  if (obraBarras && obraPieza.value === obraBarras)
    obraPieza.value = edicion?.obra || "";
  obraBarras = "";
  txt("datoBarras", "");
  show("datoBarras", false);
}
campo("pieza", "titulo").addEventListener("input", () => {
  tituloBarras = "";
  ocultarEdiciones();
});
const comics = crearComics((f) => ponerComic(f, true), () => libro);
function sagaComic(f) {
  return (
    f.obra ||
    extraer([{ text: f.titulo, confidence: 100, alto: 1, y: 0 }], [], "comic")
      .obra
  );
}
function ponerComic(f, explicito = false, visual = false) {
  if (tipo !== "comic" || !$("editor").open) return;
  if (f.opciones) {
    comics.grapa(f);
    txt(
      "estadoFoto",
      "Comprueba el código y elige una edición o escribe el título.",
    );
    return;
  }
  const titulo = campo("pieza", "titulo"),
    anterior = comics.datos();
  const otroCodigo = anterior?.codigo && anterior.codigo !== f.codigo;
  const manual =
    titulo.value.trim() &&
    !sugeridos.has("titulo") &&
    !provisionalAnterior(titulo.value) &&
    !tituloBarras;
  if (
    !explicito &&
    (otroCodigo || (manual && normal(titulo.value) !== normal(f.titulo)))
  ) {
    comics.ofrecer(
      [f],
      f.titulo,
      "La edición encontrada es distinta. Tócala para sustituir la ficha actual.",
    );
    return;
  }
  if (!explicito && anterior?.codigo === f.codigo && anterior.creditos.length) {
    txt("estadoFoto", "Edición confirmada. Se conservan tus créditos.");
    return;
  }
  titulo.value = tituloBarras = f.titulo;
  sugeridos.delete("titulo");
  const saga = sagaComic(f);
  if (explicito || !obraPieza.value || obraBarras || sugeridos.has("obra")) {
    obraPieza.value = obraBarras = saga || f.editorial || "";
    sugeridos.delete("obra");
  }
  comics.cargar(f);
  txt("datoBarras", "");
  show("datoBarras", false);
  txt(
    "estadoFoto",
    (visual ? "Portada reconocida · " : "") +
      [f.titulo, f.editorial || f.fuente].filter(Boolean).join(" · ") +
      ". Revisa los créditos y elige una firma si quieres.",
  );
  if (explicito) $("fichaComic").scrollIntoView({ block: "center" });
}
const abrirEscaner = crearEscaner((resultado, formato, codigo) => {
  if (!$("editor").open || formato !== tipo) return;
  aviso();
  tipoManual = true;
  if (formato === "comic") {
    ponerComic(resultado);
    return;
  }
  const campoTitulo = campo("pieza", "titulo");
  const reemplazar =
    !campoTitulo.value.trim() ||
    sugeridos.has("titulo") ||
    tituloBarras ||
    provisionalAnterior(campoTitulo.value);
  const usar = () => {
    campoTitulo.value = tituloBarras = resultado.titulo;
    sugeridos.delete("titulo");
    const saga =
      resultado.obra ||
      extraer(
        [{ text: resultado.titulo, confidence: 100, alto: 1, y: 0 }],
        cruces.map((r) => r.persona),
        formato,
      ).obra;
    if (
      obraBarras ||
      !obraPieza.value.trim() ||
      (saga && sugeridos.has("obra"))
    ) {
      sugeridos.delete("obra");
      obraPieza.value = obraBarras = saga;
    }
    txt("datoBarras", codigo + " · " + resultado.fuente);
    txt(
      "estadoFoto",
      "Título sugerido. Puedes guardar ya o añadir la foto de portada.",
    );
  };
  show("datoBarras");
  if (reemplazar) usar();
  else {
    txt(
      "datoBarras",
      codigo + " · " + resultado.titulo + " · " + resultado.fuente,
    );
    const b = el("button", "Usar este título", "enlace");
    b.type = "button";
    b.onclick = usar;
    $("datoBarras").append(b);
  }
});
$("escanear").onclick = () => abrirEscaner(tipo, libro);
let refFigura = null;
function ponerFigura(f) {
  refFigura = f?.ref || null;
  show("fichaFunko", !!refFigura);
  const img = $("imagenFunko");
  img.removeAttribute("src");
  show("origenFunko", !!f?.enlace);
  show("imagenFunko", !!f?.foto);
  if (!f) return;
  txt("referenciaFunko", "Funko · Ref. " + f.ref);
  if (f.enlace) $("origenFunko").href = f.enlace;
  if (f.foto) {
    img.onerror = () => show("imagenFunko", false);
    img.src = f.foto;
  }
}
$("quitarFunko").onclick = () => ponerFigura(null);
function guardarComics(seleccion) {
  if (edicion || tipo !== "comic" || leyendo || !seleccion.length) return;
  const comicsNuevos = seleccion.map((f) => ({
    titulo: f.titulo.trim().slice(0, 100),
    obra: (sagaComic(f) || f.editorial || "").slice(0, 100),
    comic: fichaGuardada(paraGuardarComic(f), libro),
  }));
  const borrador =
    fotoNueva ||
    comics.datos() ||
    ["titulo", "obra", "firma", "evento"].some((n) =>
      campo("pieza", n).value.trim(),
    ) ||
    campo("pieza", "firmada").checked;
  tarea(async () => {
    const id = editorId;
    let agregados;
    $("repetirGaleria").inert = true;
    $("filtroGaleria").disabled = true;
    txt("avisoLote", libro ? "Guardando los libros…" : "Guardando los cómics…");
    try {
      ({ agregados } = await pasaporte("guardar_comics", {
        comics: comicsNuevos,
      }));
    } catch (e) {
      if (e.code === "42501") throw e;
      txt(
        "avisoLote",
        "No se pudo confirmar el guardado. Reintenta sin perder la selección. Se omitirán los repetidos.",
      );
      return;
    } finally {
      $("repetirGaleria").inert = false;
      $("filtroGaleria").disabled = false;
    }
    if (id !== editorId) return;
    $("galeria").close();
    if (!borrador) $("editor").close();
    filtro = libro ? "libro" : "comic";
    $("estado").value = "";
    $("buscarMisCartas").value = "";
    const omitidos = comicsNuevos.length - agregados;
    const unidad = libro ? "libro" : "cómic";
    let resultado = agregados === 1 ? "1 " + unidad + " añadido." : agregados + " " + unidad + "s añadidos.";
    if (omitidos) resultado += " Ya tenías " + omitidos + ".";
    try {
      await refrescar();
    } catch {
      aviso(resultado + " Recarga para actualizar la colección.", true);
      return;
    }
    aviso(resultado + (borrador ? " Tu ficha individual sigue abierta." : ""));
  });
}
const galeria = crearGaleria({
  guardarComics,
  permiteLote: () => !edicion,
  respaldo: respaldoOP,
  tengo: (f) =>
    piezas.some(
      (p) =>
        p.tipo === tipo &&
        (tipo === "comic"
          ? p.comic &&
            claveComic({ ...p.comic, titulo: p.titulo }) === claveComic(f)
          : f.ref && (p.funko || p.swu || p.mercado) === f.ref),
    ),
  usar(key, f) {
    if (tipo !== key || !$("editor").open || ocupado || leyendo) return;
    tipoManual = true;
    if (tipo === "comic") {
      ponerComic(f, true);
    } else if (tipo === "funko") {
      limpiarBarras();
      borrarSugerencias();
      ponerFigura(f);
      campo("pieza", "titulo").value = f.titulo.slice(0, 100);
      obraPieza.value =
        f.obra ||
        extraer(
          [{ text: f.titulo, confidence: 100, alto: 1, y: 0 }],
          [],
          "funko",
        ).obra ||
        "";
      txt(
        "estadoFoto",
        f.foto
          ? "Figura vinculada. Si añades una foto propia, se mostrará en tu colección."
          : "Referencia sin imagen. Puedes añadir tu propia foto.",
      );
      $("fichaFunko").scrollIntoView({ block: "center" });
    } else {
      selector.cerrar();
      if (f.ref) accionesCarta.seleccionar(f);
      else {
        previsualizar(null);
        for (const n of ["titulo", "obra", "autor", "rareza"])
          campo("pieza", n).value = "";
        completar({ ...f, tipo: "carta", catalogo: true });
      }
      $("pieza").querySelector(".fotos").scrollIntoView({ block: "center" });
    }
  },
});
$("exclusivasMalaga").prepend(icon("destellos"));
$("exclusivasMalaga").onclick = () => {
  if (!leyendo && !ocupado) galeria("comic", "SDCC Málaga 2026");
};
$("abrirGaleria").onclick = () => {
  if (leyendo || ocupado) return;
  const nombre = campo("pieza", "titulo").value.trim();
  galeria(
    libro ? "libro" : tipo,
    $("nombreGaleria").value.trim() ||
      (!provisionalAnterior(nombre) ? nombre : ""),
  );
};
$("nombreGaleria").onkeydown = (e) => {
  if (e.key === "Enter") {
    e.preventDefault();
    $("abrirGaleria").click();
  }
};
function categoria(seccionElegida) {
  show("exclusivasMalaga", seccionElegida === "comic");
  const antesLibro = libro;
  libro = seccionElegida === "libro";
  // ISBN, encuadre y almacenamiento usan el mismo formato bibliográfico.
  const key = libro ? "comic" : seccionElegida;
  if (antesLibro !== libro) {
    $("nombreGaleria").value = "";
    comics.cerrar();
  }
  if (!comics.datos()?.editorial)
    txt("editorialComic", libro ? "Ficha del libro" : "Ficha del cómic");
  if (antesLibro !== libro || !$("editor").open)
    $("funcionCredito").value = libro ? "Autoría" : "Guion";
  $("textoComic").placeholder = libro ? "Darth Plagueis" : "Doctora Aphra 6";
  $("modosFoto").querySelector('[data-formato="comic"]').textContent = libro ? "Libro" : "Cómic";
  document.querySelector('label[for="nombreGaleria"]').textContent =
    key === "comic" ? "Buscar por título, autor o código" : "Buscar por nombre";
  $("nombreGaleria").placeholder = {
    libro: "Heredero del Imperio",
    comic: "Doctora Aphra",
    funko: "Darth Vader",
    carta: "Poggle el Menor",
  }[seccionElegida];
  if (key !== tipo) {
    $("nombreGaleria").value = "";
    ponerFigura(null);
  }
  if (key !== tipo) {
    comics.cargar(null);
    reiniciarVariantes();
    limpiarBarras();
  }
  if (key !== tipo) {
    cerrarBusqueda();
    selector.cerrar();
    if (referenciaSWU || referenciaMercado) previsualizar(null);
  }
  show("enlaceSWU", key === "carta");
  show("versionesSWU", key === "carta");
  show("buscarCarta", key === "carta");
  show("varianteCarta", key === "carta");
  show("datosCarta", key === "carta");
  for (const id of ["creditoCarta", "tipoFirma", "otraFirma"])
    show(id, key === "carta");
  show("porTitulo", key === "carta");
  show("leerTitulo", !oficial && key !== "funko" && !$("foto").hidden);
  if (key !== tipo) {
    show("usarTitulo", false);
    show("usarMarca", false);
  }
  const opcion = $("opcionBarras");
  opcion.open = false;
  show("opcionBarras", key === "comic");
  if (key === "comic") opcion.append($("escanear"), $("avisoISBN"));
  else opcion.after($("escanear"));
  show("avisoISBN", key === "comic");
  show("buscarComic", key === "comic");
  show("fichaComic", key === "comic");
  show("bloqueBarras", key === "comic" || key === "funko");
  tipo = key;
  actualizarFirmas();
  grupo("categorias", seccionElegida, (elegido) => {
    tipoManual = true;
    categoria(elegido);
    programarPrecio();
  });
}
function previsualizar(src) {
  codigoLeido = null;
  reiniciarVariantes();
  selector.cerrar();
  oficial = null;
  referenciaSWU = null;
  referenciaMercado = null;
  cancelarPrecio();
  txt("versionesSWU", "Ver versiones de Star Wars Unlimited");
  $("foto").onerror = null;
  txt("quitar", "Quitar foto");
  show("fuenteSWU", false);
  show("verOriginal", false);
  cerrarBusqueda();
  const img = $("foto");
  img.classList.remove("base-swu");
  if (src) img.src = src;
  else img.removeAttribute("src");
  show("foto", !!src);
  show("quitar", !!src);
  show("ajustar", !!src);
  show("releer", !!src);
  show("leerTitulo", !!src && tipo !== "funko");
  show("usarTitulo", false);
  show("usarMarca", false);
}
async function abrir(p = null, sugerencia = null) {
  aviso();
  const id = ++editorId;
  edicion = p;
  fotoNueva = undefined;
  originalFoto = null;
  leyendo = false;
  $("pieza").reset();
  limpiarBarras();
  sugeridos.clear();
  tipoManual = !!p || filtro === "libro";
  tipoInicial = p ? tipoVisible(p) : filtro === "libro" ? "libro" : "carta";
  categoria(tipoInicial);
  txt("titEditor", p ? "Editar pieza" : "Nueva pieza");
  show("eliminar", !!p);
  for (const key of ["titulo", "obra", "firma"])
    campo("pieza", key).value = p?.[key] || "";
  campo("pieza", "variante").value = p?.variante || "normal";
  campo("pieza", "firmada").checked = !!p?.firmada;
  $("datosCarta").open = false;
  campo("pieza", "autor").value = p?.autor || "";
  for (const k of ["rolFirma", "rolExtra", "firmaExtra"])
    campo("pieza", k).value = p?.[k] || "";
  campo("pieza", "conExtra").checked = !!p?.firmaExtra;
  actualizarFirmas();
  campo("pieza", "rareza").value = p?.rareza || "";
  const sel = campo("pieza", "evento");
  sel.replaceChildren(new Option("Sin evento asignado", ""));
  for (const ev of agenda) sel.add(new Option(ev.nombre, ev.id));
  const archivo = el("optgroup");
  archivo.label = "2026 · Firmas anteriores";
  for (const nombre of anteriores) archivo.append(new Option(nombre, nombre));
  sel.append(archivo);
  sel.onchange = () => {
    if (tipo !== "carta" && anteriores.includes(sel.value)) {
      campo("pieza", "firmada").checked = true;
      precioEditor();
    }
  };
  if (
    p?.evento &&
    !anteriores.includes(p.evento) &&
    !agenda.some((e) => e.id === p.evento)
  )
    sel.add(new Option(p.evento, p.evento));
  const otroEvento = campo("pieza", "eventoExtra");
  otroEvento.replaceChildren(
    ...Array.from(sel.children, (n) => n.cloneNode(true)),
  );
  if (
    p?.eventoExtra &&
    !Array.from(otroEvento.options).some((o) => o.value === p.eventoExtra)
  )
    otroEvento.add(new Option(p.eventoExtra, p.eventoExtra));
  otroEvento.value = p?.eventoExtra || "";
  sel.value = sugerencia?.evento.id || p?.evento || "";
  if (sugerencia) campo("pieza", "firma").value = sugerencia.persona.nombre;
  comics.cargar(p?.comic);
  ponerFigura(p?.funko ? { ref: p.funko } : null);
  if (p?.funko)
    leerFigura(p.funko).then((f) => {
      if (f && id === editorId && refFigura === p.funko) ponerFigura(f);
    });
  previsualizar(null);
  txt("estadoFoto", ayudaFoto);
  $("guardar").disabled = false;
  $("editor").showModal();
  $("editor").scrollTop = 0;
  if (p?.swu || p?.mercado) {
    referenciaSWU = p.swu || null;
    referenciaMercado = p.mercado || null;
    const f = await cargarFicha(p);
    if (
      id !== editorId ||
      referenciaSWU !== (p.swu || null) ||
      referenciaMercado !== (p.mercado || null) ||
      fotoNueva !== undefined ||
      leyendo
    )
      return;
    if (f) mostrarOficial(f);
    else
      txt(
        "estadoFoto",
        "No se pudo abrir la ficha oficial. Se conservará la referencia.",
      );
  } else if (p?.conFoto) {
    try {
      const foto = await pasaporte("foto", { id: p.id });
      if (id === editorId && fotoNueva === undefined && !leyendo)
        previsualizar(foto);
    } catch {
      if (id === editorId && fotoNueva === undefined)
        txt(
          "estadoFoto",
          "No se pudo mostrar la foto. Se conservará al guardar.",
        );
    }
  }
  if (id === editorId && p && !p.swu && !p.mercado && !leyendo) precioEditor();
}
$("nueva").onclick = $("primera").onclick = () => abrir();
function confirmarFormato(formato) {
  tipoManual = true;
  categoria(formato === "comic" && libro ? "libro" : formato);
}
const abrirVisor = crearVisor(async (lienzo, formato, ajuste, soloTitulo) => {
  if (!$("editor").open || leyendo || ocupado) return;
  confirmarFormato(formato);
  if (soloTitulo) {
    const id = editorId;
    bloquearFoto(true);
    try {
      await reconocer(lienzo, id, false, true);
    } finally {
      if (id === editorId) bloquearFoto(false);
    }
    return;
  }
  procesarFoto(lienzo, true, ajuste);
}, confirmarFormato);
$("hacer").onclick = () => abrirVisor(tipo);
$("leerTitulo").onclick = () =>
  abrirVisor(tipo, originalFoto || $("foto"), true);
$("ajustar").onclick = () => abrirVisor(tipo, originalFoto || $("foto"));
$("elegir").onclick = () => $("archivo").click();
$("quitar").onclick = () => {
  borrarSugerencias();
  fotoNueva = null;
  originalFoto = null;
  previsualizar(null);
  txt("estadoFoto", "Se quitará la foto cuando guardes.");
};
async function reducir(file) {
  const enLienzo = file instanceof HTMLCanvasElement;
  if (
    !enLienzo &&
    (!file.type.startsWith("image/") ||
      file.type.includes("svg") ||
      file.size > 20 * 1024 * 1024)
  )
    throw Error();
  const img = enLienzo ? file : new Image(),
    src = enLienzo ? null : URL.createObjectURL(file);
  try {
    if (src) {
      img.src = src;
      await img.decode();
    }
    const ancho = img.naturalWidth || img.width,
      alto = img.naturalHeight || img.height;
    if (!ancho || !alto || ancho * alto > 55000000) throw Error();
    const lienzo = document.createElement("canvas"),
      ctx = lienzo.getContext("2d", { alpha: false });
    // Leer desde el original, antes de comprimir la miniatura privada.
    const lectura = document.createElement("canvas");
    const escala = Math.min(2, 1700 / Math.max(ancho, alto));
    lectura.width = Math.max(1, Math.round(ancho * escala));
    lectura.height = Math.max(1, Math.round(alto * escala));
    const ctxLectura = lectura.getContext("2d");
    ctxLectura.fillStyle = "#fff";
    ctxLectura.fillRect(0, 0, lectura.width, lectura.height);
    ctxLectura.drawImage(img, 0, 0, lectura.width, lectura.height);
    for (const [lado, calidad] of [
      [1200, 0.86],
      [960, 0.8],
      [800, 0.73],
      [640, 0.7],
      [480, 0.6],
    ]) {
      const factor = Math.min(1, lado / Math.max(ancho, alto));
      lienzo.width = Math.max(1, Math.round(ancho * factor));
      lienzo.height = Math.max(1, Math.round(alto * factor));
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, 0, lienzo.width, lienzo.height);
      ctx.drawImage(img, 0, 0, lienzo.width, lienzo.height);
      const uri = lienzo.toDataURL("image/jpeg", calidad);
      if (uri.length < 180000 && uri.startsWith("data:image/jpeg;base64,"))
        return { foto: uri, lienzo: lectura, imagenBarras: img };
    }
    throw Error();
  } finally {
    if (src) URL.revokeObjectURL(src);
  }
}
const controlesFoto = [
  "escanear",
  "enviarComic",
  "redComic",
  "textoComic",
  "guardar",
  "hacer",
  "ajustar",
  "elegir",
  "quitar",
  "releer",
  "leerTitulo",
  "usarTitulo",
  "usarMarca",
  "porTitulo",
  "versionesSWU",
  "buscarSWU",
  "eliminar",
];
$("urlSWU").addEventListener("input", () => {
  if (lectorActivo && $("urlSWU").value.trim()) pararLectura();
});
function bloquearFoto(valor) {
  leyendo = valor;
  $("abrirGaleria").disabled = valor;
  $("exclusivasMalaga").disabled = valor;
  $("urlSWU").disabled = valor;
  show("buscarCarta", !valor && tipo === "carta");
  for (const key of controlesFoto) $(key).disabled = valor;
  for (const boton of $("categorias").children) boton.disabled = valor;
}
$("releer").onclick = async () => {
  if (leyendo || ocupado) return;
  const id = editorId;
  bloquearFoto(true);
  try {
    const img = $("foto");
    await img.decode();
    if (id !== editorId) return;
    const lienzo = document.createElement("canvas");
    lienzo.width = img.naturalWidth;
    lienzo.height = img.naturalHeight;
    lienzo.getContext("2d").drawImage(img, 0, 0);
    borrarSugerencias();
    await reconocer(lienzo, id);
  } catch {
    if (id === editorId)
      txt("estadoFoto", "No se pudo leer. Prueba con la foto original.");
  } finally {
    if (id === editorId) bloquearFoto(false);
  }
};
for (const id of ["camara", "archivo"])
  $(id).onchange = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    e.target.value = "";
    procesarFoto(file);
  };
async function procesarFoto(file, guiada = false, ajuste = false) {
  if (leyendo || ocupado || !$("editor").open) return;
  aviso();
  const actual = editorId;
  selector.cerrar();
  bloquearFoto(true);
  txt("estadoFoto", "Preparando la foto…");
  try {
    const { foto, lienzo, imagenBarras } = await reducir(file);
    if (actual !== editorId) return;
    borrarSugerencias();
    if (!ajuste || !originalFoto) originalFoto = lienzo;
    fotoNueva = foto;
    previsualizar(foto);
    await reconocer(lienzo, actual, guiada, false, imagenBarras);
  } catch {
    if (actual === editorId)
      txt(
        "estadoFoto",
        "No se ha podido abrir. Prueba con un JPG o PNG de hasta 20 MB.",
      );
  } finally {
    if (actual === editorId) {
      bloquearFoto(false);
    }
  }
}
$("pieza").onsubmit = (e) => {
  e.preventDefault();
  if (leyendo || ocupado) return;
  if (tipo === "carta" && $("urlSWU").value.trim()) {
    selector.buscar();
    $("enlaceSWU").scrollIntoView({ block: "nearest" });
    return;
  }
  tarea(async () => {
    const pieza = {
      tipo,
      id: edicion?.id,
      funko: tipo === "funko" ? refFigura : null,
      comic: tipo === "comic" ? fichaGuardada(paraGuardarComic(comics.datos()), libro) : null,
      variante:
        tipo === "carta" ? campo("pieza", "variante").value || "normal" : null,
      firmada: campo("pieza", "firmada").checked,
      foto: fotoNueva,
      swu: tipo === "carta" ? referenciaSWU : null,
      mercado: tipo === "carta" ? referenciaMercado : null,
      autor:
        tipo === "carta" ? campo("pieza", "autor").value.trim() || null : null,
      rareza:
        tipo === "carta"
          ? rareza(campo("pieza", "rareza").value.trim()) || null
          : null,
    };
    for (const n of ["titulo", "obra", "firma", "evento"])
      pieza[n] = campo("pieza", n).value.trim();
    if (tipo === "carta") {
      pieza.rolFirma = campo("pieza", "rolFirma").value || null;
      const extra = campo("pieza", "conExtra").checked;
      for (const k of ["firmaExtra", "rolExtra", "eventoExtra"])
        pieza[k] = extra ? campo("pieza", k).value.trim() || null : null;
      if (extra && !pieza.firmaExtra) {
        aviso(
          "Escribe el nombre de la segunda persona que firmó la carta.",
          true,
        );
        campo("pieza", "firmaExtra").focus();
        return;
      }
      if (!pieza.autor && pieza.rolFirma === "ilustrador")
        pieza.autor = pieza.firma || null;
      if (!pieza.autor && pieza.rolExtra === "ilustrador")
        pieza.autor = pieza.firmaExtra;
    }
    // No sustituir fotos guardadas ni perder una firma manuscrita.
    if (
      !edicion &&
      tipo === "carta" &&
      (fotoNueva || (codigoLeido && sugerenciaCatalogo)) &&
      !tieneFirma(pieza) &&
      (oficial || sugerenciaCatalogo)
    ) {
      const f = oficial || sugerenciaCatalogo;
      pieza.foto = null;
      if (f.juego) pieza.mercado = f.ref;
      else pieza.swu = f.ref;
      pieza.autor ||= f.firma || null;
      pieza.rareza ||= rareza(f.rareza) || null;
    }
    if (!pieza.titulo) {
      if (fotoNueva || (fotoNueva === undefined && edicion?.conFoto)) {
        pieza.titulo = edicion?.titulo || provisional();
      } else {
        aviso("Añade una foto o escribe el nombre de la pieza.", true);
        return;
      }
    }
    const extras = tipo === "carta" ? [...extrasFicha.values()] : [];
    let altas = [],
      listaActual;
    if (extras.length) {
      // Al marcar más impresiones se confirma también la que se reconoció en una foto antigua.
      const base = principalFicha;
      if (!base) return;
      if (base.juego) pieza.mercado = base.ref;
      else pieza.swu = base.ref;
      const [existentes, precios] = await Promise.all([
        pasaporte("lista"),
        base.juego ? null : cargarPrecios(),
      ]);
      listaActual = existentes;
      const ocupadas = await referenciasGuardadas(existentes, base, pieza.id);
      altas = nuevasVariantes(extras, ocupadas, base.ref, precios);
    }
    if (tipo === "carta" && (!edicion || !mismaCarta(pieza, edicion))) {
      // Incluye altas en otra pestaña o dispositivo. La lista no contiene fotos.
      const id = editorId;
      const lista = listaActual || (await pasaporte("lista"));
      let repetida = duplicada(pieza, lista);
      if (!repetida && juego(pieza) === "Star Wars Unlimited") {
        // El enlace usa el nombre español del set y algunas fotos, el inglés.
        const candidatas = lista.filter(
          (q) =>
            q.tipo === "carta" &&
            juego(q) === juego(pieza) &&
            tituloCoincide(q.titulo, pieza.titulo) &&
            (!q.swu || !pieza.swu),
        );
        if (candidatas.length) {
          const [indice, artistas] = await Promise.all([
            cargarSWU(),
            cargarArtistas(),
          ]);
          if (indice && artistas) {
            const identificar = (p) =>
              p.swu
                ? p
                : { ...p, swu: catalogoSWU(p, indice, artistas.sets).f?.ref };
            repetida = duplicada(
              identificar(pieza),
              candidatas.map(identificar),
            );
          }
        }
      }
      if (id !== editorId || !$("editor").open) return;
      if (
        repetida &&
        !confirm(
          "Carta repetida. Ya tienes «" +
            pieza.titulo +
            "» en tu colección. ¿Guardar otra copia?",
        )
      )
        return;
    }
    const nueva = !edicion;
    const guardada = await pasaporte("guardar", pieza);
    let agregadas = 0;
    for (const alta of altas) {
      try {
        await pasaporte("guardar", alta);
        agregadas++;
      } catch {
        // Las escrituras son independientes. No volver a insertar el ejemplar principal.
        $("editor").close();
        await refrescar();
        aviso(
          "Se guardó la carta principal. Se añadieron " +
            agregadas +
            " de " +
            altas.length +
            " versiones adicionales. Revisa la colección antes de volver a marcar las que faltan.",
          true,
        );
        return;
      }
    }
    if (seccion === "firmas" && pieza.evento && !pieza.firmada)
      seccion = "mochila";
    $("editor").close();
    if (nueva) {
      $("buscarMisCartas").value = "";
      filtro = "";
      $("estado").value = $("juego").value = $("versionCarta").value = "";
    }
    await refrescar();
    const coincidencias = cruces.filter((r) =>
      r.coincidencias.some((c) => c.pieza.id === guardada),
    ).length;
    let mensaje = "Pieza guardada.";
    if (agregadas)
      mensaje +=
        agregadas === 1
          ? " Se añadió 1 versión."
          : " Se añadieron " + agregadas + " versiones.";
    if (extras.length > altas.length)
      mensaje += " Las versiones que ya tenías se han conservado.";
    if (!pieza.firmada) {
      if (falloFirmas)
        mensaje += " No hemos podido comprobar las firmas ahora.";
      else if (coincidencias)
        mensaje +=
          " " +
          coincidencias +
          (coincidencias === 1 ? " coincidencia" : " coincidencias") +
          " en Firmas.";
      else mensaje += " Sin coincidencias por ahora.";
    }
    aviso(mensaje);
  });
};
$("eliminar").onclick = () => {
  if (edicion && confirm("¿Eliminar esta pieza y su foto?"))
    tarea(async () => {
      await pasaporte("borrar", { id: edicion.id });
      $("editor").close();
      await refrescar();
      aviso("Pieza eliminada.");
    });
};
for (const d of document.querySelectorAll(
  "dialog:not(#visor):not(#lectorBarras)",
)) {
  d.querySelector("[data-close]").onclick = () => {
    if (!ocupado) d.close();
  };
  d.oncancel = (e) => {
    if (ocupado) e.preventDefault();
  };
  d.onclose = () => {
    if (d.contains($("alerta"))) aviso();
    if (d.id === "editor") {
      $("visor").close();
      $("lectorBarras").close();
      $("galeria").close();
      comics.cerrar();
      editorId++;
      pararLectura();
      edicion = null;
      fotoNueva = undefined;
      originalFoto = null;
      previsualizar(null);
      $("pieza").reset();
      bloquearFoto(false);
    }
  };
}
async function arranque() {
  if (!url || !clavePublica) {
    show("carga", false);
    show("entrada");
    show("pendiente");
    return;
  }
  const parametros = new URLSearchParams(location.search);
  const code = parametros.get("code");
  if (location.search || location.hash)
    history.replaceState(null, "", location.pathname);
  const store = (k) =>
    k.includes("code-verifier") ? localStorage : sessionStorage;
  api = window.supabase.createClient(url, clavePublica, {
    auth: {
      flowType: "pkce",
      detectSessionInUrl: false,
      storageKey: "lsf-pasaporte-v1",
      storage: {
        getItem: (k) => store(k).getItem(k),
        setItem: (k, v) => store(k).setItem(k, v),
        removeItem: (k) => store(k).removeItem(k),
      },
    },
  });
  const eventos = fetch("data/eventos.json", {
    signal: AbortSignal.timeout(10000),
  })
    .then((r) => r.json())
    .then((data) => {
      agenda = data.filter((e) => e.estado !== "CANCELADO");
    })
    .catch(() => {});
  const ajustes = fetch(url + "/auth/v1/settings", {
    headers: { apikey: clavePublica },
    signal: AbortSignal.timeout(10000),
  })
    .then((r) => r.json())
    .then((s) => {
      google = !!s.external?.google;
    })
    .catch(() => {});
  await Promise.all([eventos, ajustes]);
  if (code) {
    const { data, error } = await api.auth.exchangeCodeForSession(code);
    if (error) {
      acceso();
      aviso(
        "El enlace ha caducado o se abrió en otro navegador. Prueba a entrar o pide otro enlace.",
        true,
      );
      return;
    }
    if (data.redirectType === "recovery") {
      acceso("clave");
      return;
    }
  }
  if (parametros.has("error")) {
    acceso();
    aviso("No se pudo completar el acceso. Vuelve a intentarlo.", true);
    return;
  }
  api.auth.onAuthStateChange((event) => {
    if (event === "SIGNED_OUT") {
      limpiar();
      usuario = null;
      perfil = null;
      acceso();
    }
  });
  const { data } = await api.auth.getSession();
  if (data.session) await iniciar();
  else acceso();
}
let seccion = location.hash === "#firmas" ? "firmas" : "coleccion",
  cruces = [],
  preparadas = new Set(),
  hoy = "",
  revisionIncompleta = false,
  falloFirmas = false;
const secciones = {
  coleccion: "misPiezas",
  firmas: "misFirmas",
  mochila: "miMochila",
};
function cerrarFirmas() {
  seccion = "coleccion";
  cruces = [];
  preparadas.clear();
  hoy = "";
  for (const id of ["invitados", "equipaje", "eventoFirma"])
    $(id).replaceChildren();
  $("buscarFirma").value = "";
  $("soloMias").checked = false;
  $("soloFaltan").checked = false;
  txt("faltan", "");
  txt("totalFirmas", "");
  txt("avisoFirmas", "");
  contadorFirmas(0);
  txt("miMochila", "Mochila");
  for (const id of ["firmas", "mochila", "coleccion", "secciones"])
    show(id, false);
}
async function obtenerFirmas(n) {
  try {
    const datos = await rpc("lsf_firmas");
    if (n !== version) return;
    const r = cruzar(agenda, piezas, datos);
    cruces = r.resultados;
    revisionIncompleta = !!r.pendientes.length;
    preparadas = new Set(datos.preparadas);
    hoy = datos.hoy;
    falloFirmas = false;
  } catch (e) {
    if (n !== version) return;
    if (e.code === "42501" || e.status === 401) throw e;
    falloFirmas = true;
    cruces = [];
    preparadas.clear();
    hoy = "";
  }
  const sel = $("eventoFirma"),
    anterior = sel.value;
  sel.replaceChildren(new Option("Todos los eventos", ""));
  for (const e of agenda)
    if (cruces.some((r) => r.evento.id === e.id))
      sel.add(new Option(e.nombre, e.id));
  if (cruces.some((r) => r.evento.id === anterior)) sel.value = anterior;
  const conCruce = cruces.filter((r) => r.coincidencias.length).length;
  contadorFirmas(conCruce);
}
function contadorFirmas(n) {
  $("misFirmas").replaceChildren();
  $("misFirmas").insertAdjacentHTML("afterbegin", Senda.icon("pen"));
  $("misFirmas").append(n ? "Firmas · " + n : "Firmas");
}
const fechaCorta = (iso) =>
  new Intl.DateTimeFormat("es-ES", {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(new Date(iso + "T12:00:00"));
function fechasEvento(e) {
  const inicio = fechaCorta(e.fechaInicioISO);
  return e.fechaInicioISO === e.fechaFinISO
    ? inicio
    : inicio + " – " + fechaCorta(e.fechaFinISO);
}
function enlaceEvento(e) {
  const a = el("a", e.nombre, "evento-privado");
  a.href = "evento.html?id=" + encodeURIComponent(e.id);
  return a;
}
function pintarFirmas() {
  const root = $("invitados");
  root.replaceChildren();
  const aviso = falloFirmas
    ? "No se pudo consultar la lista. Recarga para intentarlo de nuevo."
    : revisionIncompleta
      ? "Hay ediciones en revisión. Solo mostramos las que coinciden con la agenda actual."
      : "La asistencia de un invitado no garantiza que firme tu pieza. Comprueba las condiciones en la web oficial.";
  txt("avisoFirmas", aviso);
  const q = normal($("buscarFirma").value),
    solo = $("soloMias").checked,
    evento = $("eventoFirma").value;
  const visibles = cruces.filter(
    (r) =>
      (!evento || r.evento.id === evento) &&
      (!solo || r.coincidencias.length) &&
      (!q || r.texto.includes(q)),
  );
  txt(
    "totalFirmas",
    visibles.length === 1 ? "1 invitado" : visibles.length + " invitados",
  );
  if (!visibles.length && !falloFirmas) {
    root.append(
      el(
        "p",
        solo
          ? "Sin coincidencias por ahora. Comprueba el nombre completo del artista o apunta la saga en la ficha de tu pieza."
          : "No hay invitados verificados con estos criterios.",
        "sin-firmas",
      ),
    );
  }
  for (const filas of agrupar(visibles, (r) => r.evento.id).values()) {
    const evento = filas[0].evento;
    const h = cabeceraGrupo(enlaceEvento(evento), filas.length);
    h.append(el("small", fechasEvento(evento) + " · " + evento.ciudad));
    root.append(h);
    for (const r of filas) {
      const { persona: p } = r;
      const card = el("article", null, "panel firma");
      const estado = r.antigua
        ? "Pendiente de nueva comprobación"
        : p.firma || "Firma por confirmar";
      const cab = el("div", null, "fila");
      cab.append(
        el("span", estado, p.firma && !r.antigua ? "estado-si" : "estado-no"),
      );
      card.append(cab, el("h3", p.nombre));
      if (p.funcion) card.append(el("p", p.funcion, "peque"));
      const titulos = [...new Set([...p.sagas, ...p.obras])];
      if (titulos.length) card.append(el("p", titulos.join(" · "), "obras"));

      for (const { pieza, razon } of r.coincidencias) {
        const bloque = el("div", null, "coincide");
        bloque.append(el("small", razon), el("strong", pieza.titulo));
        const b = el(
          "button",
          pieza.evento ? "Ver en mi mochila" : "Preparar para este evento",
        );
        b.onclick = () =>
          pieza.evento ? mostrarSeccion("mochila") : abrir(pieza, r);
        bloque.append(b);
        card.append(bloque);
      }
      const pie = el("div", null, "fuente-firma"),
        a = el("a", "Fuente oficial");
      a.href = p.fuente;
      a.target = "_blank";
      a.rel = "noopener noreferrer";
      pie.append(a, el("small", "Revisado el " + fechaCorta(r.revision)));
      card.append(pie);
      root.append(card);
    }
  }
}
function pintarMochila() {
  const root = $("equipaje");
  const filtro = $("soloFaltan");
  show("filtroMochila", false);
  txt("faltan", "");
  root.replaceChildren();
  if (falloFirmas) {
    root.append(
      el(
        "p",
        "No se pudo cargar la mochila. Recarga para intentarlo de nuevo.",
      ),
    );
    return;
  }
  const grupos = gruposMochila(piezas, agenda, preparadas, hoy);
  if (!grupos.length)
    root.append(
      el(
        "p",
        "Elige un evento en la ficha de una pieza pendiente de firma para añadirla aquí.",
        "sin-firmas",
      ),
    );
  show("filtroMochila", grupos.length > 0);
  const faltan = grupos.reduce((n, g) => n + g.objetos.length - g.listas, 0);
  if (grupos.length)
    txt(
      "faltan",
      faltan === 0
        ? "¡Todo preparado!" +
            (filtro.checked ? " Desmarca el filtro para ver tus piezas." : "")
        : faltan === 1
          ? "Te falta preparar 1 pieza."
          : "Te falta preparar " + faltan + " piezas.",
    );
  for (const { evento: e, objetos, listas } of grupos) {
    if (filtro.checked && listas === objetos.length) continue;
    const grupo = el("article", null, "panel bolsa");
    grupo.append(
      enlaceEvento(e),
      el(
        "p",
        fechasEvento(e) +
          " · " +
          e.ciudad +
          (e.estado === "CONFIRMADO" ? "" : " · Fecha por confirmar"),
        "peque",
      ),
    );
    const progreso = el("progress");
    progreso.max = objetos.length;
    progreso.value = listas;
    progreso.setAttribute("aria-label", "Piezas preparadas");
    grupo.append(
      progreso,
      el("strong", listas + " de " + objetos.length + " en la mochila"),
    );
    for (const p of objetos) {
      if (filtro.checked && preparadas.has(p.id)) continue;
      const fila = el("div", null, "objeto");
      const check = el("input");
      check.id = "mochila-" + p.id;
      check.type = "checkbox";
      check.checked = preparadas.has(p.id);
      const label = el("label", null, "check");
      const detalles = el("span");
      detalles.append(
        el("strong", p.titulo),
        el("small", p.firma || clases[tipoVisible(p)][0]),
      );
      detalles.append(
        el(
          "small",
          check.checked ? "Preparada" : "Por preparar",
          "estado-pieza",
        ),
      );
      label.append(check, detalles);
      check.onchange = () => {
        if (ocupado) {
          check.checked = !check.checked;
          return;
        }
        const lista = check.checked;
        tarea(async () => {
          try {
            await rpc("lsf_firmas", {
              operacion: "preparar",
              pieza_id: p.id,
              edicion: e.id,
              lista,
            });
            if (!activo()) return;
            if (lista) preparadas.add(p.id);
            else preparadas.delete(p.id);
            pintarMochila();
            const siguiente =
              $(check.id) || root.querySelector("input") || filtro;
            siguiente.focus({ preventScroll: true });
          } catch (err) {
            check.checked = !lista;
            throw err;
          }
        });
      };
      const editar = el("button", "Editar", "enlace");
      editar.setAttribute("aria-label", "Editar " + p.titulo);
      editar.onclick = () => abrir(p);
      fila.append(label, editar);
      grupo.append(fila);
    }
    root.append(grupo);
  }
}
function mostrarSeccion(id) {
  if (!activo()) return;
  seccion = id;
  for (const [panel, boton] of Object.entries(secciones)) {
    show(panel, panel === id);
    $(boton).setAttribute("aria-pressed", String(panel === id));
  }
  if (id === "firmas") pintarFirmas();
  else $("invitados").replaceChildren();
  if (id === "mochila") pintarMochila();
  else $("equipaje").replaceChildren();
}
for (const [panel, id] of Object.entries(secciones))
  $(id).onclick = () => {
    aviso();
    mostrarSeccion(panel);
    window.scrollTo(0, 0);
  };
$("soloFaltan").onchange = pintarMochila;
$("buscarPiezas").onclick = () => mostrarSeccion("coleccion");
$("buscarFirma").oninput =
  $("eventoFirma").onchange =
  $("soloMias").onchange =
    pintarFirmas;
arranque().catch(() => {
  limpiar();
  acceso();
  aviso(
    "No se ha podido conectar con tu cuenta. Vuelve a intentarlo en unos instantes.",
    true,
  );
});
window.addEventListener("pageshow", (e) => {
  if (e.persisted) location.reload();
});
document.addEventListener("visibilitychange", () => {
  if (!document.hidden && usuario && !ocupado) {
    rpc("lsf_cuenta")
      .then((datos) => {
        if (usuario && perfil?.plan !== datos.plan)
          tarea(async () => {
            limpiar();
            await iniciar();
          });
      })
      .catch((e) => {
        if (e.status === 401 || e.code === "PGRST301") {
          limpiar();
          usuario = null;
          acceso();
        } else
          aviso(
            "Sin conexión. Conserva la pestaña abierta y vuelve a intentar guardar cuando tengas cobertura.",
            true,
          );
      });
  }
});

$("canjear").onsubmit = (e) => {
  e.preventDefault();
  tarea(async () => {
    await rpc("lsf_activar_beta", { codigo: $("codigo").value.trim() });
    $("canjear").reset();
    await refrescar();
    aviso("Ya puedes añadir tu primera pieza.");
  });
};
