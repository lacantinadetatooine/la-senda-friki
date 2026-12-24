// Compartido por la agenda, los desplegables del calendario y la ficha individual.
function textoBusqueda(valor) {
  return String(valor ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

function invitadosVisibles(ev) {
  if (ev.estado !== 'CONFIRMADO' || ev.revisionInvitados?.edicion !== ev.id) return [];
  return (ev.invitados || []).filter(p => p && p.nombre && p.fuente);
}

function textoInvitado(p) {
  return [p.nombre, ...(p.alias || []), p.funcion, ...(p.obras || [])].join(' ');
}

function resumenInvitados(ev, consulta) {
  const personas = invitadosVisibles(ev);
  if (!personas.length) return '';
  const nombres = personas.filter(p => consulta && textoBusqueda(textoInvitado(p)).includes(consulta));
  const muestra = nombres.length ? nombres : personas;
  const nombresTxt = muestra.slice(0, 2).map(p => esc(p.nombre)).join(' · ');
  const resto = muestra.length > 2 ? ' +' + (muestra.length - 2) : '';
  return `<p class="text-xs text-primary font-medium break-words" data-invitados>${nombresTxt}${resto}</p>`;
}

function panelInvitados(ev) {
  const personas = invitadosVisibles(ev);
  if (!personas.length) return '';
  const rev = ev.revisionInvitados;
  const fecha = rev.fecha.split('-').reverse().join('/');
  return `<section class="space-y-3 border-t border-outline/50 pt-4" aria-label="Invitados">
    <div class="flex flex-wrap justify-between items-center gap-2">
      <h3 class="font-bold text-base text-on-surface">Invitados · ${personas.length}</h3>
      <span class="text-xs text-on-surface-variant">Revisado el ${esc(fecha)}</span>
    </div>
    ${rev.pendiente ? '<p class="text-sm font-semibold text-secondary">No se pudo actualizar la lista. Comprueba la asistencia en la web oficial.</p>' : ''}
    <ul class="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">${personas.map(p => {
      const enlace = urlSegura(p.fuente);
      const firma = rev.pendiente ? null : p.firma;
      const alias = (p.alias || []).join(' · ');
      return `<li class="rounded-xl bg-surface-low micro-border flex flex-col gap-1.5 p-3 min-w-0 break-words">
        <span class="font-bold text-sm text-on-surface">${esc(p.nombre)}</span>
        ${p.funcion || alias ? `<span class="text-xs font-medium text-primary">${esc([p.funcion, alias].filter(Boolean).join(' · '))}</span>` : ''}
        ${p.obras?.length ? `<p class="text-xs leading-relaxed text-on-surface-variant">${esc(p.obras.join(' · '))}</p>` : ''}
        <div class="mt-auto pt-2 space-y-1">
          <p class="text-xs font-semibold ${firma ? 'text-emerald-700 dark:text-emerald-300' : 'text-on-surface-variant'}">${esc(firma || 'Firma por confirmar')}</p>
          ${enlace !== '#' ? `<a href="${esc(enlace)}" target="_blank" rel="noopener noreferrer" class="inline-block py-1 text-xs font-semibold text-primary hover:underline" aria-label="Fuente oficial de ${esc(p.nombre)}">Fuente oficial <span class="material-symbols-outlined text-[14px]" aria-hidden="true">open_in_new</span></a>` : ''}
        </div>
      </li>`;
    }).join('')}</ul>
    <p class="text-xs text-on-surface-variant leading-relaxed">Consulta los horarios, las reservas y los objetos que se pueden firmar en la web del evento.</p>
  </section>`;
}
