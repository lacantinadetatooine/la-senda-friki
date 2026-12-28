import {
  codigoEnTexto,
  codigoComicEnTexto,
  normalizarCodigo,
  tipoCodigo,
  decodificar,
  buscarCodigo,
  votar,
} from "./codigos.mjs?v=44";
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
    const codigo = normalizarCodigo(valor, tipo);
    if (!codigo) {
      mensaje(
        tipo === "funko"
          ? "Revisa las cifras. Usa el código de barras o las 5 cifras de Item No. de la base."
          : "Revisa las cifras. Usa un ISBN de 10 o 13 cifras o el código de la grapa con su suplemento.",
      );
      return;
    }
    input.value = codigo.startsWith("0") ? codigo.slice(1) : codigo;
    if (tipoCodigo(codigo) !== tipo) {
      mensaje(
        tipo === "comic"
          ? "Comprueba el ISBN o el código de la grapa."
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
        ? "Buscando la edición…"
        : "Buscando en el catálogo de Funko…",
    );
    try {
      const resultado = await buscarCodigo(codigo, tipo, control.signal);
      if (!vigente(id)) return;
      if (!resultado) {
        if (tipo === "comic") {
          cerrar();
          aplicar({ codigo, opciones: [] }, tipo, codigo);
          return;
        }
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
          advanced: [{ focusMode: "continuous" }],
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
      mensaje(
        tipo === "comic"
          ? "Centra el código y acércalo hasta que ocupe la mitad de la pantalla."
          : "Centra las barras verticales sobre la línea.",
      );
      const control = (peticion = new AbortController());
      const historial = [];
      const inicio = performance.now();
      async function detectar() {
        if (!vigente(id)) return;
        try {
          const codigo = await decodificar(video, true, {
            tipo,
            signal: control.signal,
          });
          if (!vigente(id)) return;
          if (votar(historial, codigo)) {
            consultar(codigo);
            return;
          }
          if (performance.now() - inicio > 6500)
            mensaje(
              tipo === "funko"
                ? "Acerca el código de Funko o elige «Foto del código» para leer también el Item No."
                : "Si no lo lee, aleja un poco el móvil para que enfoque, busca más luz o elige «Foto del código».",
            );
          espera = setTimeout(detectar, 120);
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
      const lectura = (peticion = new AbortController());
      let codigo = await decodificar(img, false, {
        tipo,
        signal: lectura.signal,
      });
      if (!vigente(id)) return;
      if (!codigo) {
        mensaje(
          tipo === "comic"
            ? "Buscando las cifras impresas…"
            : "Buscando el número Item No. en la etiqueta…",
        );
        const control = (peticion = new AbortController());
        const plazo = setTimeout(() => {
          if (vigente(id)) {
            detener();
            mensaje(
              tipo === "comic"
                ? "Escribe el código o prueba la portada."
                : "Prueba con las 5 cifras de Item No.",
            );
          }
        }, 20000);
        try {
          const lienzo = document.createElement("canvas");
          const escala = Math.min(
            2,
            2000 / Math.max(img.naturalWidth, img.naturalHeight),
          );
          lienzo.width = Math.round(img.naturalWidth * escala);
          lienzo.height = Math.round(img.naturalHeight * escala);
          lienzo
            .getContext("2d")
            .drawImage(img, 0, 0, lienzo.width, lienzo.height);
          const { leer } = await import("./lectura.mjs?v=26");
          codigo = (tipo === "comic" ? codigoComicEnTexto : codigoEnTexto)(
            await leer(lienzo, control.signal, () => {}),
          );
        } finally {
          clearTimeout(plazo);
        }
      }
      if (!vigente(id)) return;
      if (codigo) consultar(codigo);
      else
        mensaje(
          "No he podido leer las barras. Haz la foto más cerca (el código debe ocupar buena parte de la imagen), con luz y sin reflejos, o escribe las cifras.",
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
  return (formato, libro = false) => {
    tipo = formato;
    $("etiquetaCodigo").textContent =
      tipo === "funko"
        ? "Código de barras o Item No. (5 cifras)"
        : "ISBN, EAN o UPC con suplemento";
    $("titBarras").textContent =
      libro ? "Escanear libro" : tipo === "comic" ? "Escanear cómic" : "Escanear Funko";
    $("guiaBarras").textContent =
      tipo === "comic"
        ? "Centra las barras y deja visibles las cifras pequeñas de la derecha. Si no hay código, vuelve y busca el título."
        : "Acerca el código de la base hasta llenar el marco. Usa la etiqueta de Funko con «Item No.».";
    $("privacidadBarras").textContent =
      tipo === "comic"
        ? "Las grapas se consultan en el catálogo local. Solo se envía el ISBN a Open Library y Google Books. La imagen del código se queda en tu dispositivo."
        : "Consulta local. La imagen del código no se guarda ni sustituye la foto de la caja.";
    modal.showModal();
    modal.scrollTop = 0;
    camara();
  };
}
