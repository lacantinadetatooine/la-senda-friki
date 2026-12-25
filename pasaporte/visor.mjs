import { formatos, calcular, evaluar } from "./encuadre.mjs?v=21";
const $ = (id) => document.getElementById(id);
export function crearVisor(alCapturar, confirmarFormato) {
  const modal = $("visor"),
    previo = $("previa"),
    video = $("directo"),
    marco = $("marcoFoto"),
    zoom = $("zoomFoto"),
    auto = $("automatica"),
    boton = $("capturar");
  const ctx = previo.getContext("2d", { alpha: false });
  const muestra = document.createElement("canvas");
  muestra.width = muestra.height = 112;
  const mini = muestra.getContext("2d", { willReadFrequently: true });
  let fuente,
    flujo,
    turno = 0,
    animacion,
    ancho,
    alto,
    formato,
    ancha,
    soloTitulo,
    fija,
    dx,
    dy,
    arrastre,
    geo,
    anterior,
    desde,
    ultimo = 0;
  const reiniciar = () => {
    anterior = null;
    desde = 0;
    marco.classList.remove("listo");
    $("avanceFoto").hidden = true;
  };
  function estado(mensaje, ok = false) {
    const el = $("consejoFoto");
    if (el.textContent !== mensaje) el.textContent = mensaje;
    el.classList.toggle("listo", ok);
    marco.classList.toggle("listo", ok);
  }
  function detener() {
    turno++;
    cancelAnimationFrame(animacion);
    flujo?.getTracks().forEach((t) => t.stop());
    video.srcObject = null;
    flujo = fuente = arrastre = geo = null;
    previo.width = 1;
    muestra.width = 112;
    reiniciar();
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
    $("autoFoto").hidden = true;
    zoom.disabled = true;
  }
  function ajustar() {
    reiniciar();
    const info = soloTitulo
      ? { ratio: 3.4, zonas: [[0, 1]] }
      : formatos[formato];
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
    marco.children[1].hidden = info.zonas.length < 2;
    info.zonas.forEach(([a, b], i) => {
      marco.children[i].style.top = a * 100 + "%";
      marco.children[i].style.height = (b - a) * 100 + "%";
    });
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
    $("instruccionesFoto").textContent = soloTitulo
      ? "Encaja solo las letras del título en el marco. Se conservará la foto completa."
      : formatos[tipo].guia;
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
    alCapturar(salida, formato, fija, soloTitulo);
  }
  function actualizar(t) {
    if (!modal.open || !fuente || fija) return;
    animacion = requestAnimationFrame(actualizar);
    if (video.readyState < 2 || !geo) return;
    if (ancho !== video.videoWidth || alto !== video.videoHeight) {
      ancho = video.videoWidth;
      alto = video.videoHeight;
      ajustar();
    }
    dibujar();
    if (t - ultimo < 160) return;
    ultimo = t;
    const [x, y, w, h] = geo.origen;
    mini.clearRect(0, 0, 112, 112);
    mini.drawImage(
      video,
      x - w * 0.08,
      y - h * 0.08,
      w * 1.16,
      h * 1.16,
      0,
      0,
      112,
      112,
    );
    const { gris, aviso } = evaluar(
      mini.getImageData(0, 0, 112, 112).data,
      112,
      anterior,
    );
    anterior = gris;
    if (aviso || arrastre) {
      $("avanceFoto").hidden = true;
      desde = 0;
      estado(aviso || "Centra la pieza.");
      return;
    }
    if (!auto.checked) {
      $("avanceFoto").hidden = true;
      estado("Buen encuadre. Pulsa «Hacer foto».", true);
      return;
    }
    if (!desde) desde = t;
    const avance = Math.min(1, (t - desde) / 1000);
    $("avanceFoto").hidden = false;
    $("avanceFoto").style.transform = "scaleX(" + avance + ")";
    estado("¡Quieto! Foto automática en 1 segundo…", true);
    if (avance >= 1) capturar();
  }
  async function abrir(tipo, imagen = null, titulo = false) {
    if (modal.open) return;
    const id = ++turno;
    fija = !!imagen;
    soloTitulo = fija && titulo;
    $("modosFoto").hidden = soloTitulo;
    $("nativa").parentElement.hidden = soloTitulo;
    ancha = false;
    dx = dy = 0;
    zoom.value = "1";
    zoom.disabled = false;
    ancho = imagen?.naturalWidth || imagen?.width || 1080;
    alto = imagen?.naturalHeight || imagen?.height || 1920;
    fuente = imagen;
    $("autoFoto").hidden = fija;
    $("titVisor").textContent = soloTitulo
      ? "Encuadra el título"
      : fija
        ? "Ajustar encuadre"
        : "Encuadra tu pieza";
    boton.textContent = soloTitulo
      ? "Leer título"
      : fija
        ? "Usar recorte"
        : "Hacer foto";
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
  auto.onchange = reiniciar;
  previo.onpointerdown = (e) => {
    if (!fuente || !e.isPrimary) return;
    previo.setPointerCapture(e.pointerId);
    arrastre = [e.clientX - dx, e.clientY - dy];
    reiniciar();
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
