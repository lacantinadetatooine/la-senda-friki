// Los perfiles se reciben con la sesión autorizada. No dependen de la miniatura ni de la foto.
export function normal(texto) {
  return String(texto ?? "")
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^\p{Letter}\p{Number}]+/gu, " ")
    .trim();
}

function contiene(texto, termino) {
  return termino && (" " + texto + " ").includes(" " + termino + " ");
}

export function motivo(p, invitado, evento) {
  if (p.firmada || (p.evento && p.evento !== evento)) return "";
  const nombre = normal(p.firma);
  if (nombre) {
    return [invitado.nombre, ...(invitado.alias || [])].some(
      (n) => normal(n) === nombre,
    )
      ? "Artista elegido"
      : "";
  }
  if (p.tipo === "comic" && Array.isArray(p.comic?.creditos)) {
    const alias = [invitado.nombre, ...(invitado.alias || [])].map(normal);
    const credito = p.comic.creditos.find(
      (c) => Array.isArray(c) && c[0] && alias.includes(normal(c[0])),
    );
    if (credito) return "Crédito del cómic · " + credito[1];
  }
  const obra = normal(p.obra);
  const titulo = normal(p.titulo);
  const creditos = [...invitado.obras, ...invitado.sagas]
    .filter(Boolean)
    .sort((a, b) => b.length - a.length);
  for (const credito of creditos) {
    const texto = normal(credito);
    if (!texto) continue;
    if (
      obra &&
      (obra === texto || (texto.length >= 4 && contiene(obra, texto)))
    )
      return "Obra o saga · " + credito;
    if (!obra && texto.length >= 4 && contiene(titulo, texto))
      return "Título · " + credito;
  }
  return "";
}

export function cruzar(agenda, piezas, { catalogo, hoy }) {
  const resultados = [];
  const pendientes = [];
  for (const ficha of catalogo) {
    const e = agenda.find((x) => x.id === ficha.evento);
    if (
      !e ||
      e.estado !== "CONFIRMADO" ||
      e.fechaFinISO < hoy ||
      !ficha.perfiles.length
    )
      continue;
    const avance = e.avanceInvitados;
    if (
      e.fechaInicioISO !== ficha.inicio ||
      e.fechaFinISO !== ficha.fin ||
      avance?.edicion !== e.id ||
      avance.pendiente ||
      !Array.isArray(avance.nombres) ||
      avance.nombres.length !== Math.min(ficha.perfiles.length, 3) ||
      !avance.nombres.every((n) =>
        ficha.perfiles.some((p) => normal(p.nombre) === normal(n)),
      )
    ) {
      pendientes.push(e.nombre);
      continue;
    }
    const antigua =
      Date.parse(hoy) - Date.parse(ficha.revision) > 14 * 86400000;
    for (const persona of ficha.perfiles) {
      if (!persona.nombre || !persona.fuente?.startsWith("https://")) continue;
      const coincidencias = [];
      for (const pieza of piezas) {
        const razon = motivo(pieza, persona, e.id);
        if (razon) coincidencias.push({ pieza, razon });
      }
      const texto = normal(
        [
          persona.nombre,
          ...persona.alias,
          persona.funcion,
          ...persona.obras,
          ...persona.sagas,
          e.nombre,
          e.recinto,
          e.ciudad,
          e.comunidad,
          e.categoria,
          ...(e.badges || []),
        ].join(" "),
      );
      resultados.push({
        evento: e,
        persona,
        coincidencias,
        texto,
        revision: ficha.revision,
        antigua,
      });
    }
  }
  resultados.sort(
    (a, b) =>
      Number(!!b.coincidencias.length) - Number(!!a.coincidencias.length) ||
      a.evento.fechaInicioISO.localeCompare(b.evento.fechaInicioISO) ||
      a.persona.nombre.localeCompare(b.persona.nombre, "es"),
  );
  return { resultados, pendientes };
}

export function gruposMochila(piezas, agenda, preparadas, hoy) {
  return agenda
    .filter((e) => e.fechaFinISO >= hoy && e.estado !== "CANCELADO")
    .map((evento) => {
      const objetos = piezas.filter(
        (p) => !p.firmada && p.evento === evento.id,
      );
      return {
        evento,
        objetos,
        listas: objetos.filter((p) => preparadas.has(p.id)).length,
      };
    })
    .filter((g) => g.objetos.length)
    .sort((a, b) =>
      a.evento.fechaInicioISO.localeCompare(b.evento.fechaInicioISO),
    );
}
