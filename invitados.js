// Compartido por la agenda, los desplegables del calendario y la ficha individual.
function textoBusqueda(valor) {
  return String(valor ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

function panelInvitados(ev) {
  const avance = ev.avanceInvitados;
  if (ev.estado !== 'CONFIRMADO' || avance?.edicion !== ev.id ||
      !Array.isArray(avance?.nombres) || !avance.nombres.length) return '';
  const nombres = avance.nombres.slice(0, 3);
  return `<section class="space-y-3 border-t border-outline/50 pt-4" aria-label="Invitados">
    <h3 class="font-bold text-base text-on-surface">Avance de invitados</h3>
    <ul class="flex flex-wrap gap-2">${nombres.map(nombre =>
      `<li class="rounded-lg bg-surface-low micro-border px-3 py-2 text-sm font-semibold text-on-surface break-words max-w-full">${esc(nombre)}</li>`
    ).join('')}</ul>
    ${avance.pendiente ? '<p class="text-xs text-on-surface-variant">Avance pendiente de actualizar.</p>' : ''}
    <div class="flex items-start gap-2 text-sm text-on-surface-variant">
      <span class="material-symbols-outlined text-secondary text-[18px] mt-0.5" aria-hidden="true">lock</span>
      <p><strong class="text-secondary">Próximamente con suscripción</strong><br>
      Consulta la lista completa, sus obras y las firmas anunciadas.</p>
    </div>
  </section>`;
}
