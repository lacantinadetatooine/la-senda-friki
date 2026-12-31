(() => {
  const boton = document.getElementById("instalarApp");
  const aviso = document.getElementById("avisoApp");
  const pantalla = matchMedia("(display-mode: standalone)");
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const android = /Android/.test(navigator.userAgent);
  const clave = "lsf-aviso-instalar";
  let solicitud, guia, instalada = false, descartado = false;
  try {
    descartado = localStorage.getItem(clave) === "cerrado";
  } catch {}

  function pintar() {
    const ocultar = instalada || pantalla.matches || navigator.standalone === true;
    boton.hidden = ocultar;
    if (aviso) aviso.hidden = ocultar || descartado || !!location.hash;
    if (ocultar && guia?.open) guia.close();
    if (guia) guia.querySelector(".primary").hidden = !solicitud;
  }
  function cerrarAviso() {
    descartado = true;
    try {
      localStorage.setItem(clave, "cerrado");
    } catch {}
    pintar();
  }

  window.addEventListener("beforeinstallprompt", (evento) => {
    evento.preventDefault();
    solicitud = evento;
    pintar();
  });
  window.addEventListener("appinstalled", () => {
    instalada = true;
    solicitud = null;
    cerrarAviso();
  });
  pantalla.addEventListener("change", pintar);
  window.addEventListener("hashchange", pintar);
  window.addEventListener("pageshow", pintar);

  function pasos() {
    if (ios) return [
      "Abre La Senda Friki en Safari y pulsa Compartir (el cuadrado con la flecha hacia arriba).",
      "Elige «Añadir a pantalla de inicio». Si no aparece, revisa «Editar acciones».",
      "Si ves «Abrir como app web», déjalo activado. Pulsa «Añadir».",
    ];
    if (android) return [
      "Abre esta página en Chrome y toca el menú ⋮.",
      "Elige «Añadir a pantalla de inicio» o «Instalar aplicación».",
      "Confirma la instalación. Si solo se ofrece un acceso directo, también puedes añadirlo.",
    ];
    if (/Macintosh/.test(navigator.userAgent) && /Version\/.+Safari\//.test(navigator.userAgent))
      return ["En Safari, abre el menú Archivo y elige «Añadir al Dock».",
        "Confirma el nombre y pulsa «Añadir». Esta opción requiere macOS Sonoma o posterior."];
    return [
      "Abre La Senda Friki en Chrome o Edge en una ventana normal.",
      "Pulsa el icono de instalación en la barra de direcciones. También puedes buscar «Instalar» en el menú del navegador.",
      "Confirma con «Instalar». Si ya la instalaste, búscala entre tus aplicaciones.",
    ];
  }
  function mostrarGuia() {
    if (!guia) {
      guia = document.createElement("dialog");
      guia.id = "guiaApp";
      guia.setAttribute("aria-labelledby", "tituloGuiaApp");
      guia.innerHTML = `<form method="dialog">
        <div class="kit"><img src="ui/app-192.png" width="48" height="48" alt="">
          <h2 id="tituloGuiaApp">Instalar La Senda Friki</h2>
          <button type="submit" class="round" aria-label="Cerrar instrucciones">×</button>
        </div>
        <ol></ol>
        <p>Necesitas conexión para consultar la agenda y el Pasaporte.</p>
        <button type="button" class="pill primary" hidden>Instalar app</button>
      </form>`;
      for (const texto of pasos()) {
        const paso = document.createElement("li");
        paso.textContent = texto;
        guia.querySelector("ol").append(paso);
      }
      guia.querySelector(".primary").onclick = instalar;
      document.body.append(guia);
    }
    pintar();
    guia.showModal();
  }
  async function instalar() {
    if (!solicitud) return mostrarGuia();
    const evento = solicitud;
    solicitud = null;
    if (guia?.open) guia.close();
    try {
      await evento.prompt();
      const { outcome } = await evento.userChoice;
      if (outcome === "accepted") instalada = true;
      cerrarAviso();
    } catch {
      mostrarGuia();
    }
  }
  boton.onclick = instalar;
  if (aviso) {
    document.getElementById("instalarAhora").onclick = instalar;
    document.getElementById("cerrarAviso").onclick = () => {
      cerrarAviso();
      boton.focus({ preventScroll: true });
    };
  }
  pintar();
  if ("serviceWorker" in navigator && window.isSecureContext)
    navigator.serviceWorker.register("./sw.js").catch(() => {
      // La agenda también funciona si el navegador restringe los service workers.
    });
})();
