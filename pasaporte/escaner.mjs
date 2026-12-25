import { ean, tipoCodigo, decodificar, buscarCodigo } from "./codigos.mjs";
const $ = (id) => document.getElementById(id);
export function crearEscaner(aplicar) {
  const modal = $("lectorBarras"),
    video = $("videoBarras"),
    input = $("numeroBarras"),
    archivo = $("archivoBarras");
  let turno = 0,
    flujo,
    espera,
    peticion,
    tipo;
  const vigente = (id) => modal.open && id === turno;
  const mensaje = (t) => ($("estadoBarras").textContent = t);
  function detener() {
    turno++;
    clearTimeout(espera);
    peticion?.abort();
    peticion = null;
    flujo?.getTracks().forEach((t) => t.stop());
    flujo = null;
    video.srcObject = null;
    $("campoBarras").hidden = true;
    $("reintentarBarras").hidden = false;
    $("buscarBarras").disabled = false;
  }
  function cerrar() {
    detener();
    modal.close();
  }
  async function consultar(valor) {
    detener();
    const codigo = ean(valor);
    if (!codigo) {
      mensaje(
        "Revisa las cifras. Debe ser un UPC de 12 o un EAN de 13 dígitos válido.",
      );
      return;
    }
    input.value = codigo.startsWith("0") ? codigo.slice(1) : codigo;
    if (tipoCodigo(codigo) !== tipo) {
      mensaje(
        tipo === "comic"
          ? "Este código no es un ISBN de libro compatible. En grapas con UPC, prueba la foto de portada."
          : "No tenemos este prefijo en el catálogo de Funko. Prueba la foto de la caja.",
      );
      return;
    }
    const id = turno;
    const control = (peticion = new AbortController());
    const plazo = setTimeout(() => control.abort(), 9000);
    $("buscarBarras").disabled = true;
    mensaje(
      tipo === "comic"
        ? "Consultando el ISBN en Open Library…"
        : "Buscando en el catálogo de Funko…",
    );
    try {
      const resultado = await buscarCodigo(codigo, tipo, control.signal);
      if (!vigente(id)) return;
      if (!resultado) {
        mensaje(
          "Código leído, sin ficha en el catálogo. Puedes volver y usar la foto de la pieza.",
        );
        return;
      }
      cerrar();
      aplicar(resultado, tipo, input.value);
    } catch {
      if (vigente(id))
        mensaje(
          "El catálogo no responde. Inténtalo otra vez o usa la foto de la pieza.",
        );
    } finally {
      clearTimeout(plazo);
      if (vigente(id)) $("buscarBarras").disabled = false;
    }
  }
  async function camara() {
    detener();
    const id = turno;
    input.value = "";
    $("campoBarras").hidden = false;
    $("reintentarBarras").hidden = true;
    mensaje("Abriendo la cámara…");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: "environment" },
          width: { ideal: 1920 },
          height: { ideal: 1080 },
        },
        audio: false,
      });
      if (!vigente(id)) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      flujo = stream;
      video.srcObject = stream;
      stream.getVideoTracks()[0].onended = () => {
        if (vigente(id)) {
          detener();
          mensaje("Cámara detenida. Puedes volver a abrirla.");
        }
      };
      await video.play();
      if (!vigente(id)) return;
      mensaje("Centra las barras verticales sobre la línea.");
      let anterior = "";
      async function detectar() {
        if (!vigente(id)) return;
        try {
          const codigo = await decodificar(video, true);
          if (!vigente(id)) return;
          if (codigo && codigo === anterior) {
            consultar(codigo);
            return;
          }
          anterior = codigo;
          espera = setTimeout(detectar, 230);
        } catch {
          if (vigente(id)) {
            detener();
            mensaje(
              "No se pudo iniciar el lector. Puedes escribir las cifras.",
            );
          }
        }
      }
      detectar();
    } catch {
      if (vigente(id)) {
        detener();
        mensaje(
          "Cámara no disponible. Elige una foto del código o escribe las cifras.",
        );
      }
    }
  }
  $("elegirBarras").onclick = () => {
    detener();
    mensaje("Elige una imagen con el código completo.");
    archivo.click();
  };
  archivo.onchange = async () => {
    const file = archivo.files[0];
    archivo.value = "";
    if (!file || !modal.open) return;
    detener();
    input.value = "";
    const id = turno;
    if (
      !file.type.startsWith("image/") ||
      file.type.includes("svg") ||
      file.size > 20 * 1024 * 1024
    ) {
      mensaje("Elige una imagen JPG o PNG de hasta 20 MB.");
      return;
    }
    mensaje("Leyendo las barras en tu dispositivo…");
    const img = new Image(),
      url = URL.createObjectURL(file);
    try {
      img.src = url;
      await img.decode();
      if (!vigente(id)) return;
      if (img.naturalWidth * img.naturalHeight > 55000000) throw Error();
      const codigo = await decodificar(img);
      if (!vigente(id)) return;
      if (codigo) consultar(codigo);
      else
        mensaje(
          "No se distinguen las barras. Incluye los márgenes blancos o prueba con las cifras.",
        );
    } catch {
      if (vigente(id))
        mensaje("No se pudo leer la imagen. Prueba con otra foto.");
    } finally {
      URL.revokeObjectURL(url);
    }
  };
  input.oninput = () => {
    detener();
    mensaje("Comprueba las cifras y pulsa «Buscar código».");
  };
  $("teclearBarras").onsubmit = (e) => {
    e.preventDefault();
    consultar(input.value);
  };
  $("reintentarBarras").onclick = camara;
  $("cerrarBarras").onclick = cerrar;
  modal.onclose = () => {
    if (!modal.open) detener();
  };
  window.addEventListener("pagehide", cerrar);
  document.addEventListener("visibilitychange", () => {
    if (document.hidden && modal.open && !$("campoBarras").hidden) {
      detener();
      mensaje("Cámara en pausa.");
    }
  });
  return (formato) => {
    tipo = formato;
    $("titBarras").textContent =
      tipo === "comic" ? "Escanear ISBN" : "Escanear Funko";
    $("guiaBarras").textContent =
      tipo === "comic"
        ? "Busca el código de la contraportada que empieza por 978 o 979."
        : "Busca el código de barras en la base de la caja. Incluye los dos márgenes blancos.";
    $("privacidadBarras").textContent =
      tipo === "comic"
        ? "Se consulta el ISBN en Open Library. La imagen del código se queda en tu dispositivo."
        : "Consulta local. La imagen del código no se guarda ni sustituye la foto de la caja.";
    modal.showModal();
    modal.scrollTop = 0;
    camara();
  };
}
