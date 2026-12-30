import { formatos, calcular } from "./encuadre.mjs?v=21";
const $ = (id) => document.getElementById(id);
export function crearVisor(alCapturar, confirmarFormato) {
  const modal = $("visor"),
    previo = $("previa"),
    video = $("directo"),
    marco = $("marcoFoto"),
    zoom = $("zoomFoto"),
    boton = $("capturar");
  const ctx = previo.getContext("2d", { alpha: false });
  let fuente,
    flujo,
    turno = 0,
    animacion,
    ancho,
    alto,
    formato,
    ancha,
    fija,
    dx,
    dy,
    arrastre,
    geo;
  function estado(mensaje) {
    const el = $("consejoFoto");
    if (el.textContent !== mensaje) el.textContent = mensaje;
  }
  function detener() {
    turno++;
    cancelAnimationFrame(animacion);
    flujo?.getTracks().forEach((t) => t.stop());
    video.srcObject = null;
    flujo = fuente = arrastre = geo = null;
    previo.width = 1;
  }
  function cerrar() {
    detener();
    modal.close();
  }
  function error(texto) {
    detener();
    boton.disabled = true;
    marco.hidden = true;
    estado(texto);
    $("instruccionesFoto").textContent =
      "Puedes usar la cámara del móvil o elegir una imagen de la galería.";
    zoom.disabled = true;
  }
  function ajustar() {
    const info = formatos[formato];
    const w = previo.clientWidth,
      h = previo.clientHeight;
    if (!w || !h) return;
    const pixel = Math.min(window.devicePixelRatio || 1, 2);
    previo.width = Math.round(w * pixel);
    previo.height = Math.round(h * pixel);
    ctx.setTransform(pixel, 0, 0, pixel, 0, 0);
    geo = calcular(
      ancho,
      alto,
      w,
      h,
      formato === "funko" && ancha ? 1.32 : info.ratio,
      Number(zoom.value),
      dx,
      dy,
      fija,
    );
    dx = geo.dx;
    dy = geo.dy;
    ["left", "top", "width", "height"].forEach(
      (k, i) => (marco.style[k] = geo.marco[i] + "px"),
    );
    $("nivelFoto").textContent =
      Number(zoom.value).toLocaleString("es-ES") + "×";
    if (fuente) dibujar();
  }
  function elegir(tipo) {
    formato = tipo;
    for (const b of $("modosFoto").children)
      b.setAttribute("aria-pressed", b.dataset.formato === tipo);
    $("anchoFoto").hidden = tipo !== "funko";
    $("anchoFoto").setAttribute("aria-pressed", ancha);
    $("instruccionesFoto").textContent = "Centra la pieza en el marco y ajusta el zoom.";
    ajustar();
  }
  function dibujar() {
    ctx.clearRect(0, 0, previo.clientWidth, previo.clientHeight);
    ctx.drawImage(fuente, ...geo.destino);
  }
  function capturar() {
    if (!modal.open || !fuente || !geo || boton.disabled) return;
    const [x, y, w, h] = geo.origen;
    const escala = Math.min(1, 2200 / Math.max(w, h));
    const salida = document.createElement("canvas");
    salida.width = Math.round(w * escala);
    salida.height = Math.round(h * escala);
    salida
      .getContext("2d")
      .drawImage(fuente, x, y, w, h, 0, 0, salida.width, salida.height);
    cerrar();
    alCapturar(salida, formato);
  }
  function actualizar() {
    if (!modal.open || !fuente || fija) return;
    animacion = requestAnimationFrame(actualizar);
    if (video.readyState < 2 || !geo) return;
    if (ancho !== video.videoWidth || alto !== video.videoHeight) {
      ancho = video.videoWidth;
      alto = video.videoHeight;
      ajustar();
    }
    dibujar();
  }
  async function abrir(tipo, imagen = null) {
    if (modal.open) return;
    const id = ++turno;
    fija = !!imagen;
    ancha = false;
    dx = dy = 0;
    zoom.value = "1";
    zoom.disabled = false;
    ancho = imagen?.naturalWidth || imagen?.width || 1080;
    alto = imagen?.naturalHeight || imagen?.height || 1920;
    fuente = imagen;
    $("titVisor").textContent = fija ? "Ajustar encuadre" : "Encuadra tu pieza";
    boton.textContent = fija ? "Usar recorte" : "Hacer foto";
    boton.disabled = !fija;
    marco.hidden = false;
    modal.showModal();
    modal.scrollTop = 0;
    elegir(tipo);
    if (fija) {
      estado("Arrastra la imagen y ajusta el zoom.");
      return;
    }
    estado("Abriendo la cámara…");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: "environment" },
          width: { ideal: 1920 },
          height: { ideal: 1080 },
        },
        audio: false,
      });
      if (id !== turno || !modal.open) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      flujo = stream;
      stream.getVideoTracks()[0].onended = () => {
        if (id === turno) error("La cámara se ha detenido.");
      };
      video.srcObject = stream;
      await video.play();
      if (id !== turno || !modal.open) return;
      fuente = video;
      ancho = video.videoWidth;
      alto = video.videoHeight;
      ajustar();
      estado("Pulsa «Hacer foto» cuando quieras.");
      boton.disabled = false;
      animacion = requestAnimationFrame(actualizar);
    } catch (e) {
      if (id === turno)
        error(
          e.name === "NotAllowedError"
            ? "Sin permiso para usar la cámara."
            : "No se pudo abrir la cámara en directo.",
        );
    }
  }
  const redimensionar = () => {
    if (modal.open) ajustar();
  };
  if (window.ResizeObserver) new ResizeObserver(redimensionar).observe(previo);
  else window.addEventListener("resize", redimensionar);
  zoom.oninput = ajustar;
  previo.onpointerdown = (e) => {
    if (!fuente || !e.isPrimary) return;
    previo.setPointerCapture(e.pointerId);
    arrastre = [e.clientX - dx, e.clientY - dy];
  };
  previo.onpointermove = (e) => {
    if (!arrastre || !e.isPrimary) return;
    dx = e.clientX - arrastre[0];
    dy = e.clientY - arrastre[1];
    ajustar();
  };
  previo.onlostpointercapture = () => (arrastre = null);
  $("modosFoto").onclick = (e) => {
    if (e.target.dataset.formato) elegir(e.target.dataset.formato);
  };
  $("anchoFoto").onclick = () => {
    ancha = !ancha;
    elegir(formato);
  };
  $("cerrarVisor").onclick = cerrar;
  boton.onclick = capturar;
  $("nativa").onclick = () => {
    confirmarFormato(formato);
    cerrar();
    $("camara").click();
  };
  $("galeriaVisor").onclick = () => {
    confirmarFormato(formato);
    cerrar();
    $("archivo").click();
  };
  modal.onclose = () => {
    if (!modal.open) detener();
  };
  window.addEventListener("pagehide", cerrar);
  document.addEventListener("visibilitychange", () => {
    if (document.hidden && modal.open && !fija) cerrar();
  });
  return abrir;
}
