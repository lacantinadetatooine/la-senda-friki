import { normal } from "./coincidencias.mjs";

let promesa;
export function cargarArtistas() {
  return (promesa ??= fetch(new URL("./artistas.json?v=23", import.meta.url), {
    signal: AbortSignal.timeout(10500),
  })
    .then((r) => {
      if (!r.ok) throw Error();
      return r.json();
    })
    .catch(() => {
      promesa = null;
      return null;
    }));
}
const compacta = (t) => normal(t).replaceAll(" ", "");
const unico = (a) => (new Set(a).size === 1 ? a[0] : "");
const marca = (texto, n) => (" " + texto + " ").includes(" " + normal(n) + " ");
const codigoBase = (id) => id.split("_")[0];
const ficha = (titulo, obra, firma) => ({
  titulo,
  obra,
  firma,
  tipo: "carta",
  catalogo: true,
});

// No inferir el dibujante de la primera impresión de una carta. Una misma
// referencia puede tener varias ilustraciones, incluso sin crédito público.
function resolver(grupo, obra, pie) {
  if (!grupo.length) return null;
  const conCredito = grupo.filter(
    ([, a]) => a && normal(a).length >= 4 && marca(pie, a),
  );
  const candidatos = conCredito.length ? conCredito : grupo;
  const titulo = unico(candidatos.map(([n]) => n));
  if (!titulo) return null;
  return ficha(titulo, obra, unico(candidatos.map(([, a]) => a)));
}
export function porIlustracion(id, datos) {
  if (!datos) return null;
  if (Object.hasOwn(datos.op, id))
    return ficha(datos.op[id][0], "One Piece", datos.op[id][1]);
  const [set, n] = id.split("-");
  const filas = datos.sw.filter(([s, num]) => s === set && n === num);
  const resultado = resolver(
    filas.map(([, , t, a]) => [t, a]),
    "Star Wars",
    "",
  );
  const sub = unico(filas.map((f) => f[4]));
  return resultado && sub ? { ...resultado, sub } : resultado;
}

// Comparar fragmentos distintivos de las reglas solo como indicios de la
// referencia del líder. Nunca se utilizan como título ni como crédito.
function porReglas(lineas, lideres) {
  if (!lideres) return "";
  const cuerpo =
    " " +
    normal(
      lineas
        .filter((l) => !l.soloCatalogo && l.y >= 0.36 && l.y < 0.865)
        .map((l) => l.text)
        .join(" "),
    ) +
    " ";
  const candidatos = [];
  for (const [id, pistas] of Object.entries(lideres)) {
    let primera = -1;
    for (const pista of pistas) {
      const i = cuerpo.indexOf(" " + pista + " ");
      if (i < 0) continue;
      if (primera < 0) primera = i;
      else if (Math.abs(i - primera) >= 20) {
        candidatos.push(id);
        break;
      }
    }
  }
  return unico(candidatos);
}

function fichaOP(grupo, pie, lateral) {
  const marcaLeida = lateral?.text
    .trim()
    .replace(/^[^a-zA-Z0-9@]+|[^a-zA-Z0-9]+$/g, "")
    .replace(/\s*\.\s*/g, ".")
    .replace(/(\.[a-z]{2,6})\s+\w$/i, "$1");
  if (marcaLeida && lateral.confidence >= 40) {
    const creditos = grupo.filter(
      ([, a]) =>
        a && compacta(a).length >= 4 && compacta(a) === compacta(marcaLeida),
    );
    if (creditos.length) return resolver(creditos, "One Piece", "");
    // Un alias o marca de una impresión personalizada puede no ser el
    // ilustrador. Ofrecerlo por separado sin rellenar la firma a ciegas.
    if (
      lateral.confidence >= 60 &&
      /^@?[a-zA-Z][a-zA-Z0-9_.-]{2,28}\.[a-zA-Z]{2,6}$/.test(marcaLeida)
    ) {
      const titulo = unico(grupo.map(([n]) => n));
      return titulo
        ? { ...ficha(titulo, "One Piece", ""), marcaLateral: marcaLeida }
        : null;
    }
  }
  return resolver(grupo, "One Piece", pie);
}

export function reconocerEdicion(lineas, datos) {
  if (!datos || !lineas.length) return null;
  const cabeceras = lineas
    .filter(
      (l) =>
        !l.lateral && l.y < 0.3 && l.confidence >= (l.soloCatalogo ? 56 : 50),
    )
    .map((l) => normal(l.text));
  const cabecera = cabeceras.join(" ");
  const franja = lineas.filter((l) => l.y >= 0.74);
  const pie = normal(franja.map((l) => l.text).join(" "));
  const codigos = new Set();
  for (const l of franja) {
    const m = l.text
      .toUpperCase()
      .match(
        /(?:^|[^A-Z0-9])((?:[O0]P|ST|EB|PRB)[0-9O]{2}|P)[\s–—-]*([\dO]{3})(?!\d)/,
      );
    if (m)
      codigos.add(
        m[1].replace(/^0P/, "OP").replace(/O(?!P)/g, "0") +
          "-" +
          m[2].replace(/O/g, "0"),
      );
  }
  const nombres = new Set(
    franja
      .filter((l) => l.y <= 0.93 && l.confidence >= (l.soloCatalogo ? 48 : 60))
      .map((l) => compacta(l.text)),
  );
  const indiciosOP =
    /\b(?:characters?|leader|one piece|straw hat|pirates|don|your opponent|life|counter|blocker)\b/.test(
      normal(
        lineas
          .filter((l) => l.y > 0.38)
          .map((l) => l.text)
          .join(" "),
      ),
    );
  const impreso = unico([...codigos]);
  const reglas = indiciosOP ? porReglas(lineas, datos.lideres) : "";
  const numero = impreso || reglas;
  if (numero || nombres.size) {
    const porCodigo = [],
      porNombre = [];
    for (const [id, f] of Object.entries(datos.op)) {
      if (numero && numero === codigoBase(id)) porCodigo.push(f);
      if (
        nombres.has(compacta(f[0])) &&
        (indiciosOP || compacta(f[0]).length >= 9)
      )
        porNombre.push(f);
    }
    if (porCodigo.length || porNombre.length) {
      if (
        porNombre.length &&
        porCodigo.length &&
        !porCodigo.some(([t]) => nombres.has(compacta(t)))
      )
        return null;
      if (reglas && impreso && impreso !== reglas) return null;
      const grupo = porCodigo.length ? porCodigo : porNombre;
      if (!impreso && reglas && !porNombre.length) {
        // Una referencia recuperada solo por las reglas no prueba qué
        // ilustración se imprimió.
        const titulo = unico(grupo.map(([n]) => n));
        if (titulo)
          return fichaOP(
            [[titulo, ""]],
            "",
            lineas.find((l) => l.lateral),
          );
      }
      return fichaOP(
        grupo,
        pie,
        lineas.find((l) => l.lateral),
      );
    }
  }
  const set = pie.match(
    /\b([a-z0-9]{3,4}) (es|en|de|it|fr) (?:[a-z] )?(\d{3,4})\b/,
  );
  // Mantener el título original cuando el pie remite al catálogo inglés.
  if (set && set[2] !== "es") return null;
  const encabezados = new Set(cabeceras.map(compacta));
  const opciones = [];
  const contexto =
    /\b(?:unidad|lider|terrestre|espacial|espacio|evento|mejora|star wars|base|ground|space|unit)\b/.test(
      cabecera,
    );
  const prefijos = [...encabezados].filter((k) => k.length >= 9);
  const pieCompacto = compacta(pie);
  for (const [s, n, t, a, sub] of datos.sw) {
    const clave = compacta(t);
    const nombre = clave.length >= 4 && encabezados.has(clave);
    const subtitulo = sub && sub.length >= 10 && encabezados.has(compacta(sub));
    const referencia = set && set[1] === s.toLowerCase() && set[3] === n;
    if (!nombre && !subtitulo && !referencia) {
      // Solo recuperar un título cortado si coinciden también el tipo y el
      // crédito al pie. Tolerar una letra perdida en créditos largos.
      if (
        !contexto ||
        !prefijos.some(
          (k) => clave.startsWith(k) && clave.length - k.length <= 4,
        )
      )
        continue;
      const autor = compacta(a);
      if (autor.length < 10) continue;
      for (let j = 0; j < autor.length; j++) {
        if (pieCompacto.includes(autor.slice(0, j) + autor.slice(j + 1))) {
          opciones.push({ t, a, peso: 2 });
          break;
        }
      }
      continue;
    }
    const credito = a && normal(a).length >= 4 && marca(pie, a);
    if (
      !contexto &&
      !credito &&
      !referencia &&
      !subtitulo &&
      (!nombre || !t.includes(" ") || clave.length < 8)
    )
      continue;
    opciones.push({
      t,
      a,
      sub: subtitulo ? sub : "",
      peso:
        (referencia ? 12 : 0) +
        (nombre ? 6 : 0) +
        (subtitulo ? 4 : 0) +
        (credito ? 5 : 0),
    });
  }
  if (!opciones.length) return null;
  const max = Math.max(...opciones.map((o) => o.peso));
  const mejores = opciones.filter((o) => o.peso === max);
  const resultado = resolver(
    mejores.map((o) => [o.t, o.a]),
    "Star Wars",
    pie,
  );
  const sub = unico(mejores.map((o) => o.sub));
  return resultado && sub ? { ...resultado, sub } : resultado;
}

export function sugerencias(consulta, datos) {
  const q = compacta(consulta);
  if (!datos || q.length < 3) return [];
  const porId = new Map();
  for (const [id, [nombre, autor]] of Object.entries(datos.op)) {
    if (compacta(codigoBase(id)).includes(q) || compacta(nombre).includes(q))
      porId.set(id, { ...ficha(nombre, "One Piece", autor), codigo: id });
  }
  for (const [s, n, t, a, sub] of datos.sw) {
    if (compacta(s + n).includes(q) || compacta(t).includes(q))
      porId.set(s + n, {
        ...ficha(t, "Star Wars", a),
        codigo: s + " " + n,
        sub,
      });
  }
  return [...porId.values()]
    .sort(
      (a, b) =>
        Number(compacta(b.codigo) === q) - Number(compacta(a.codigo) === q),
    )
    .slice(0, 12);
}
