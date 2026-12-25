// Compartido por la agenda, los desplegables del calendario y la ficha individual.
function textoBusqueda(valor) {
  return String(valor ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function panelInvitados(ev) {
  const avance = ev.avanceInvitados;
  if (
    ev.estado !== "CONFIRMADO" ||
    avance?.edicion !== ev.id ||
    !Array.isArray(avance?.nombres) ||
    !avance.nombres.length
  )
    return "";
  const nombres = avance.nombres.slice(0, 3);
  return `<section class="avance" aria-label="Invitados">
    <h3 class="av-title">Avance de invitados</h3>
    <ul>${nombres.map((nombre) => `<li>${esc(nombre)}</li>`).join("")}</ul>
    ${avance.pendiente ? '<p class="muted">Avance pendiente de actualizar.</p>' : ""}
    <div class="lock">
      ${Senda.icon("lock")}
      <p><a href="pasaporte.html#firmas">Pasaporte Beta y Premium</a> ·
      Consulta la lista completa, sus obras y las firmas anunciadas.</p>
    </div>
  </section>`;
}
