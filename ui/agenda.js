"use strict";
const $ = (id) => document.getElementById(id);
const { icon } = Senda;
const MESES_NOMBRES =
  "enero febrero marzo abril mayo junio julio agosto septiembre octubre noviembre diciembre".split(
    " ",
  );
const categorias = {
  comic: "Cómic",
  manga: "Manga",
  cultura: "Cultura",
  gaming: "Gaming",
};
const hoy = new Date();
let mes = new Date(hoy.getFullYear(), hoy.getMonth(), 1),
  eventos = [],
  favoritos = leerFavoritos(),
  fallo = false;
const diasAbiertos = new Set(),
  fichas = new Set();
const esFicha = !!$("contenidoEvento");
const vista = () =>
  location.hash === "#favoritos"
    ? "favoritos"
    : location.hash === "#agenda"
      ? "agenda"
      : "calendario";
function esc(texto) {
  return String(texto ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function urlSegura(url, permitirRelativa = false) {
  const limpia = String(url ?? "").trim();
  if (!limpia) return "#";
  if (limpia.startsWith("https://")) return limpia;
  if (
    permitirRelativa &&
    limpia.startsWith("carteles/") &&
    /^[a-zA-Z0-9_./-]+$/.test(limpia) &&
    !limpia.includes("..")
  )
    return limpia;
  return "#";
}

function leerFavoritos() {
  try {
    const data = JSON.parse(localStorage.getItem("lsf-favoritos") || "[]");
    return Array.isArray(data) ? data.filter((x) => typeof x === "string") : [];
  } catch {
    return [];
  }
}

function parsearFechaISO(isoStr, esFin) {
  if (typeof isoStr !== "string") return null;
  const soloFecha = isoStr.slice(0, 10);
  const m = soloFecha.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return null;
  const anio = Number(m[1]);
  const mes = Number(m[2]) - 1;
  const dia = Number(m[3]);
  return esFin
    ? new Date(anio, mes, dia, 23, 59, 59, 999)
    : new Date(anio, mes, dia, 0, 0, 0, 0);
}

function parsearRangoFechas(ev) {
  const inicio = parsearFechaISO(ev.fechaInicioISO, false);
  const fin = parsearFechaISO(ev.fechaFinISO || ev.fechaInicioISO, true);
  if (!inicio || !fin) return null;
  return { inicio, fin };
}

function formatearRangoFechas(ev) {
  const rango = parsearRangoFechas(ev);
  if (!rango) return "Fechas por confirmar";
  const { inicio, fin } = rango;
  const d1 = inicio.getDate();
  const d2 = fin.getDate();
  const m1 = MESES_NOMBRES[inicio.getMonth()];
  const m2 = MESES_NOMBRES[fin.getMonth()];
  const a1 = inicio.getFullYear();
  const a2 = fin.getFullYear();

  if (a1 === a2 && m1 === m2 && d1 === d2) return `${d1} ${m1} ${a1}`;
  if (a1 === a2 && m1 === m2) return `${d1} - ${d2} ${m1} ${a1}`;
  if (a1 === a2) return `${d1} ${m1} - ${d2} ${m2} ${a1}`;
  return `${d1} ${m1} ${a1} - ${d2} ${m2} ${a2}`;
}

async function compartirEvento(ev) {
  const btn = document.getElementById("btnCompartir");
  const url = window.location.href;
  const texto = `${ev.nombre} (${formatearRangoFechas(ev)}) en ${ev.recinto}, ${ev.ciudad}`;
  if (navigator.share) {
    try {
      await navigator.share({ title: ev.nombre, text: texto, url });
      return;
    } catch {
      return;
    }
  }
  try {
    await navigator.clipboard.writeText(url);
    if (btn) {
      const orig = btn.innerHTML;
      btn.textContent = "Enlace copiado ✓";
      setTimeout(() => {
        btn.innerHTML = orig;
      }, 2000);
    }
  } catch {
    window.prompt("Copia este enlace:", url);
  }
}

const tituloMes = (d) =>
  d
    .toLocaleString("es-ES", { month: "long", year: "numeric" })
    .replace(/^./, (c) => c.toUpperCase());
const numero = (n) => String(n).padStart(2, "0");
const clave = (d) =>
  [d.getFullYear(), numero(d.getMonth() + 1), numero(d.getDate())].join("-");
const enlace = (e) => "evento.html?id=" + encodeURIComponent(e.id);
const proximos = () =>
  eventos.find(
    (e) =>
      parsearRangoFechas(e).fin >= hoy &&
      e.estado !== "CANCELADO" &&
      coincideCalendario(e),
  );
function cartel(e) {
  const src = urlSegura(e.cartel, true);
  const cat = Object.hasOwn(categorias, e.categoria) ? e.categoria : "cultura";
  return `<span class="poster art-${cat}">${icon(cat === "gaming" ? "grid" : cat === "comic" ? "books" : "compass")}
 ${src === "#" ? "" : `<img loading="lazy" alt="Cartel de ${esc(e.nombre)}" src="${esc(src)}">`}
 ${e.cartelProvisional || src === "#" ? "<small>Provisional</small>" : ""}</span>`;
}
document.addEventListener(
  "error",
  (ev) => {
    const img = ev.target;
    if (!img.matches?.(".poster img")) return;
    const parent = img.parentElement;
    img.remove();
    if (!parent.querySelector("small"))
      parent.insertAdjacentHTML("beforeend", "<small>Sin cartel</small>");
  },
  true,
);
function estado(e) {
  const ok = e.estado === "CONFIRMADO";
  const nombre =
    {
      CANCELADO: "Cancelado",
      APLAZADO: "Aplazado",
      CONFIRMADO: "Confirmado",
      PENDIENTE: "Por confirmar",
    }[e.estado] || "Orientativa";
  return `<span class="status ${ok ? "ok" : "warn"}">${icon(ok ? "check" : "clock")}${esc(nombre)}</span>`;
}
function favorito(e, grande = false) {
  const on = favoritos.includes(e.id);
  const label = on ? "Quitar de favoritos" : "Guardar en favoritos";
  return `<button type="button" class="heart ${grande ? "pill" : "round"}" data-action="fav" data-id="${esc(e.id)}" aria-label="${label}" title="${label}" aria-pressed="${on}">${icon("fav")}${grande ? (on ? "Guardado" : "Guardar") : ""}</button>`;
}
function meta(e) {
  return `<div class="meta"><span>${icon("cal")}${formatearRangoFechas(e)}</span><span>${icon("pin")}<span>${esc(e.recinto)} · ${esc(e.ciudad)}</span></span></div>`;
}
function oficial(e) {
  const url = urlSegura(e.enlaceExterno);
  return url === "#"
    ? ""
    : `<a class="official" href="${esc(url)}" target="_blank" rel="noopener noreferrer">Web oficial ${icon("external")}</a>`;
}
function detalle(e, full = false) {
  const pais =
    e.pais === "AD" || e.pais === "Andorra" || e.comunidad === "Andorra"
      ? "Andorra"
      : "España";
  const lugar = [e.recinto, e.direccion, e.ciudad, e.comunidad]
    .filter(Boolean)
    .join(" · ");
  const q = encodeURIComponent(
    [e.recinto, e.direccion, e.ciudad, pais].filter(Boolean).join(", "),
  );
  return `<div class="detalle">
 <p>${esc(e.descripcion || "Sin descripción adicional.")}</p>
 <div class="tags">${(e.badges || []).map((b) => `<span>${esc(b)}</span>`).join("")}</div>
 ${panelInvitados(e)}
 <div class="mapa"><div><h3>Ubicación</h3><span>${esc(lugar)}</span></div>
 <a href="https://www.google.com/maps/search/?api=1&amp;query=${q}" target="_blank" rel="noopener noreferrer">Abrir en Google Maps ${icon("external")}</a></div>
 <iframe title="Mapa de ${esc(e.nombre)}" loading="lazy" referrerpolicy="no-referrer" src="https://maps.google.com/maps?q=${q}&amp;z=14&amp;output=embed"></iframe>
 ${full ? "" : `<div class="actions">${oficial(e)}<a class="pill primary" href="${enlace(e)}">Ficha completa ${icon("arrow")}</a></div>`}
 </div>`;
}
function accesoWeb(e) {
  const url = urlSegura(e.enlaceExterno);
  return url === "#"
    ? ""
    : `<a class="web" href="${esc(url)}" target="_blank" rel="noopener noreferrer" aria-label="Web oficial de ${esc(e.nombre)}">Web ${icon("external")}</a>`;
}
function tarjeta(e, dia = "") {
  const id = esc(e.id),
    k = dia + "_" + e.id,
    abierta = fichas.has(k);
  const data = `data-action="${dia ? "toggle-ev-cal" : "toggle-ev"}" data-id="${id}" data-key="${dia}" aria-expanded="${abierta}"`;
  return `<article class="surface event ${abierta ? "open" : ""}">
 <div class="summary">
 <button class="cover" ${data} aria-label="Detalles de ${esc(e.nombre)}">${cartel(e)}</button>
 <div class="info"><div class="labels"><span class="category">${esc(categorias[e.categoria] || "Cultura")}</span>${estado(e)}</div>
 <h3><a href="${enlace(e)}">${esc(e.nombre)}</a></h3>${meta(e)}</div>
 ${favorito(e)}<div class="quick">${accesoWeb(e)}<button class="pill primary expand" ${data}>${abierta ? "Cerrar" : "Ver ficha"} ${icon("down")}</button></div>
 </div>${abierta ? detalle(e) : ""}</article>`;
}
function actualizarFavoritos() {
  $("navFavCount").textContent = favoritos.length
    ? "(" + favoritos.length + ")"
    : "";
}
function agenda() {
  const solo = vista() === "favoritos",
    q = textoBusqueda($("inputBuscar").value);
  const visibles = eventos.filter(
    (e) =>
      (!solo || favoritos.includes(e.id)) &&
      textoBusqueda(e.nombre).includes(q),
  );
  $("titulo").textContent = solo ? "Mis favoritos" : "Agenda de eventos";
  $("estadoFuente").textContent = fallo
    ? "Error de conexión"
    : solo
      ? "Guardados en este navegador"
      : eventos.length +
        " eventos · " +
        new Set(eventos.map((e) => e.comunidad).filter(Boolean)).size +
        " territorios";
  $("results").textContent = q
    ? visibles.length + (visibles.length === 1 ? " resultado" : " resultados")
    : "";
  const abiertas = [...fichas].filter((k) => k.startsWith("_")).length;
  $("btnContraerTodos").hidden = !abiertas;
  $("btnContraerTodos").textContent = "Contraer fichas (" + abiertas + ")";
  let mesPrevio = "";
  $("contenedorEventos").innerHTML = visibles
    .map((e) => {
      const grupo = tituloMes(parsearRangoFechas(e).inicio);
      const etiqueta =
        grupo === mesPrevio ? "" : `<h2 class="month">${grupo}</h2>`;
      mesPrevio = grupo;
      return etiqueta + tarjeta(e);
    })
    .join("");
  const empty = $("sinResultados");
  empty.hidden = !!visibles.length;
  empty.querySelector("h2").textContent = fallo
    ? "No se pudo cargar la agenda"
    : solo && !q
      ? "Aún no tienes favoritos"
      : "Sin resultados";
  empty.querySelector("p").textContent = fallo
    ? "Comprueba tu conexión e inténtalo de nuevo."
    : solo && !q
      ? "Pulsa el corazón de un evento para guardarlo aquí."
      : "Prueba con otro nombre de evento.";
  $("btnResetFiltros").textContent = fallo
    ? "Reintentar"
    : "Ver todos los eventos";
}
let temaCal = "todos";
function coincideCalendario(e) {
  return (
    (temaCal === "todos" || temaCal === e.categoria) &&
    (!$("calFavoritos").checked || favoritos.includes(e.id))
  );
}
function delDia(fecha) {
  return eventos.filter((e) => {
    const r = parsearRangoFechas(e);
    return fecha >= r.inicio && fecha <= r.fin && coincideCalendario(e);
  });
}
function breve(e) {
  return e.nombre
    .replace(/\s*\([^)]+\)\s*$/, "")
    .replace(/\s+20\d\d$/, "")
    .replace(/^Salón del Cómic de /, "Cómic ")
    .replace(/^(?:[IVX]+ )?Feria del Cómic de /, "Feria Cómic ");
}
function tema(e) {
  return Object.hasOwn(categorias, e.categoria) ? e.categoria : "cultura";
}
function calendario() {
  const year = mes.getFullYear(),
    m = mes.getMonth(),
    inicio = (mes.getDay() + 6) % 7;
  const cantidad = new Date(year, m + 1, 0).getDate();
  const total = new Map();
  $("calMesTitulo").textContent = tituloMes(mes);
  let html = "";
  for (
    let d = 1 - inicio;
    d <= Math.ceil((cantidad + inicio) / 7) * 7 - inicio;
    d++
  ) {
    const fecha = new Date(year, m, d),
      key = clave(fecha);
    if (d < 1 || d > cantidad) {
      html +=
        '<span class="outside" aria-hidden="true">' +
        fecha.getDate() +
        "</span>";
      continue;
    }
    const items = delDia(fecha);
    const actual = clave(hoy) === key ? 'aria-current="date"' : "";
    if (!items.length) {
      html += "<span " + actual + ">" + d + "</span>";
      continue;
    }
    items.forEach((e) => {
      if (!total.has(e.id)) total.set(e.id, e);
    });
    const label =
      d +
      " de " +
      MESES_NOMBRES[m] +
      ", " +
      items.length +
      (items.length === 1 ? " evento. " : " eventos. ") +
      items.map((e) => e.nombre).join(", ");
    const primero = items[0];
    html += `<button data-action="toggle-dia" data-key="${key}" data-tema="${tema(primero)}" aria-label="${esc(label)}" title="${esc(label)}" aria-expanded="${diasAbiertos.has(key)}" aria-controls="calDesplegables" ${actual}>
      ${cartel(primero)}
      <span class="slot-head"><b>${d}</b>${items.length > 1 ? `<span class="dayCount">${items.length}</span>` : ""}</span>
      <span class="slot-info">${items.map((e) => `<span class="slot-title"><span class="dot" data-tema="${tema(e)}"></span><span class="title">${esc(breve(e))}</span></span>`).join("")}
      ${items.length === 1 ? `<small>${esc(primero.ciudad)}</small>` : ""}</span>
    </button>`;
  }
  $("calGrid").innerHTML = html;
  $("calTotal").textContent = fallo
    ? "Error de conexión"
    : total.size + (total.size === 1 ? " evento" : " eventos");
  $("calResumen").textContent = "Eventos de " + MESES_NOMBRES[m];
  $("calCitas").innerHTML =
    [...total.values()]
      .map(
        (e) =>
          `<a class="cita" href="${enlace(e)}">${cartel(e)}<span><small>${formatearRangoFechas(e)}</small>${esc(breve(e))}</span></a>`,
      )
      .join("") ||
    `<p>${fallo ? "No se pudo cargar el calendario." : temaCal !== "todos" || $("calFavoritos").checked ? "Ningún evento coincide con estos filtros." : "Todavía no hay eventos publicados para este mes."}</p>`;
  $("btnProximoEvento").disabled = !proximos();
  $("btnProximoEvento").title =
    proximos()?.nombre || "Sin próximos eventos para esta selección";
  for (const key of diasAbiertos)
    if (!delDia(parsearFechaISO(key)).length) diasAbiertos.delete(key);
  $("btnCerrarDiasCal").hidden = !diasAbiertos.size;
  $("calDesplegables").innerHTML = [...diasAbiertos]
    .sort()
    .map((key) => {
      const fecha = parsearFechaISO(key);
      return `<div class="day" id="dia-${key}"><button class="between" data-action="toggle-dia" data-key="${key}" aria-expanded="true">${fecha.toLocaleDateString("es-ES", { weekday: "long", day: "numeric", month: "long", year: "numeric" })} ${icon("down")}</button>
    ${delDia(fecha)
      .map((e) => tarjeta(e, key))
      .join("")}</div>`;
    })
    .join("");
}
function cerrarDias() {
  diasAbiertos.clear();
  fichas.forEach((k) => {
    if (!k.startsWith("_")) fichas.delete(k);
  });
}
function irAFecha(e, abrir = false) {
  cerrarDias();
  const rango = e && parsearRangoFechas(e);
  const fecha =
    !rango || (rango.inicio <= hoy && hoy <= rango.fin) ? hoy : rango.inicio;
  mes = new Date(fecha.getFullYear(), fecha.getMonth(), 1);
  if (abrir) diasAbiertos.add(clave(fecha));
  calendario();
  if (abrir) $("dia-" + clave(fecha))?.scrollIntoView({ block: "nearest" });
}
function pintarFicha() {
  const id = new URLSearchParams(location.search).get("id");
  const ev = eventos.find((e) => e.id === id);
  if (!ev) {
    $("contenidoEvento").innerHTML =
      `<div class="surface empty"><h1>${fallo ? "No se pudo cargar la ficha" : "Evento no encontrado"}</h1><a class="pill primary" href="index.html">Ver la agenda</a></div>`;
    return;
  }
  document.title = ev.nombre + " · La Senda Friki";
  $("contenidoEvento").innerHTML = `<article class="surface single">
 <div class="artwork">${cartel(ev)}</div><div class="details">
 <div class="labels"><span class="category">${esc(categorias[ev.categoria] || "Cultura")}</span>${estado(ev)}</div>
 <h1>${esc(ev.nombre)}</h1>${meta(ev)}
 <div class="actions">${oficial(ev)}${favorito(ev, true)}<button class="pill" id="btnCompartir">${icon("share")} Compartir</button></div>
 ${detalle(ev, true)}</div></article>`;
  $("btnCompartir").onclick = () => compartirEvento(ev);
}
let vistaMarcada;
function marcarVista(tab) {
  if (tab === vistaMarcada) return;
  vistaMarcada = tab;
  document.querySelectorAll(".navlinks a").forEach((a) => {
    const active = a.hash === "#" + tab;
    a.classList.toggle("active", active);
    if (active) a.setAttribute("aria-current", "page");
    else a.removeAttribute("aria-current");
  });
}
function navegar() {
  const tab = vista();
  $("calendario").hidden = tab === "favoritos";
  agenda();
  marcarVista(tab);
  if (tab === "agenda") $("agenda").scrollIntoView();
  else window.scrollTo(0, 0);
}
function iniciarAgenda() {
  $("btnProximoEvento").onclick = () => irAFecha(proximos(), true);
  $("btnHoy").onclick = () => irAFecha(null);
  $("btnCerrarDiasCal").onclick = () => {
    cerrarDias();
    calendario();
    $("calendario").scrollIntoView();
  };
  $("calTemas").onclick = (event) => {
    const b = event.target.closest("[data-tema]");
    if (!b) return;
    temaCal = b.dataset.tema;
    for (const t of $("calTemas").querySelectorAll("button"))
      t.setAttribute("aria-pressed", t === b);
    cerrarDias();
    calendario();
  };
  $("calFavoritos").onchange = () => {
    cerrarDias();
    calendario();
  };
  for (const [id, n] of [
    ["btnMesPrev", -1],
    ["btnMesNext", 1],
  ])
    $(id).onclick = () => {
      cerrarDias();
      mes.setMonth(mes.getMonth() + n);
      calendario();
    };
  $("btnContraerTodos").onclick = () => {
    fichas.forEach((k) => {
      if (k.startsWith("_")) fichas.delete(k);
    });
    agenda();
  };
  const movil = matchMedia("(max-width: 820px)");
  function elegirVista(cuadricula) {
    $("contenedorEventos").classList.toggle("grid", cuadricula);
    $("btnVistaGrid").setAttribute("aria-pressed", cuadricula);
    $("btnVistaLista").setAttribute("aria-pressed", !cuadricula);
  }
  const vistaInicial = () => elegirVista(movil.matches);
  vistaInicial();
  movil.addEventListener("change", vistaInicial);
  for (const id of ["btnVistaGrid", "btnVistaLista"])
    $(id).onclick = () => {
      movil.removeEventListener("change", vistaInicial);
      elegirVista(id === "btnVistaGrid");
    };
  $("btnResetFiltros").onclick = () => {
    if (fallo) {
      location.reload();
      return;
    }
    $("inputBuscar").value = "";
    location.hash = "agenda";
    agenda();
  };
  $("inputBuscar").oninput = agenda;
  window.addEventListener("hashchange", navegar);

  window.addEventListener(
    "scroll",
    () => {
      if (vista() === "favoritos") return;
      const visible =
        $("agenda").getBoundingClientRect().top <= 130
          ? "agenda"
          : "calendario";
      marcarVista(visible);
    },
    { passive: true },
  );
  navegar();
}
document.addEventListener("click", (event) => {
  const btn = event.target.closest("[data-action]");
  if (!btn) return;
  const { action, key, id } = btn.dataset;
  const container = btn.closest("#agenda,#calendario,#contenidoEvento");
  const toggle = (s, k) => (s.has(k) ? s.delete(k) : s.add(k));
  if (action === "fav") {
    favoritos = favoritos.includes(id)
      ? favoritos.filter((x) => x !== id)
      : [...favoritos, id];
    try {
      localStorage.setItem("lsf-favoritos", JSON.stringify(favoritos));
    } catch {}
    actualizarFavoritos();
    if (esFicha) pintarFicha();
    else {
      agenda();
      calendario();
    }
  } else if (action === "toggle-dia") {
    toggle(diasAbiertos, key);
    calendario();
    const dia = $("dia-" + key);
    if (dia) {
      const rect = dia.getBoundingClientRect();
      if (rect.top > innerHeight - 245) dia.scrollIntoView({ block: "start" });
      if (event.detail === 0) dia.querySelector("button").focus();
    } else if (btn.closest(".day")) {
      $("calGrid")
        .querySelector('[data-key="' + key + '"]')
        ?.scrollIntoView({ block: "center" });
    }
  } else {
    toggle(fichas, key + "_" + id);
    if (key) calendario();
    else agenda();
  }
  // La lista se vuelve a crear al cambiar una ficha. Conserva el foco del teclado.
  if (container && !btn.isConnected) {
    const target = [...container.querySelectorAll("[data-action]")].find(
      (b) =>
        b.dataset.action === action &&
        b.dataset.id === id &&
        b.dataset.key === key &&
        b.className === btn.className,
    );
    if (target && document.activeElement === document.body)
      target.focus({ preventScroll: true });
  }
});
window.addEventListener("pageshow", (e) => {
  if (e.persisted) {
    favoritos = leerFavoritos();
    actualizarFavoritos();
    if (esFicha) pintarFicha();
    else {
      agenda();
      calendario();
    }
  }
});
async function cargar() {
  try {
    const resp = await fetch("data/eventos.json");
    if (!resp.ok) throw Error();
    eventos = (await resp.json())
      .filter((e) => parsearRangoFechas(e))
      .sort((a, b) => a.fechaInicioISO.localeCompare(b.fechaInicioISO));
  } catch {
    fallo = true;
  }
  actualizarFavoritos();
  if (esFicha) pintarFicha();
  else {
    irAFecha(proximos() || eventos[0]);
    iniciarAgenda();
  }
}
cargar();
