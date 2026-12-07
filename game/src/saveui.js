// Finestre dei salvataggi: recupero dopo danni e salvataggi incompatibili (prima che il gioco parta).
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

export function askChoice(title, text, options) {
  return new Promise((resolve) => {
    const el = document.createElement('div');
    el.id = 'savechoice';
    el.style.cssText = 'position:fixed;inset:0;z-index:999;background:rgba(5,8,12,.88);display:flex;align-items:center;justify-content:center;padding:16px';
    el.innerHTML = `<div style="max-width:560px;background:#151a20;border:1px solid #3a4450;border-radius:12px;padding:20px;color:#eee;font:15px system-ui">
      <h3 style="margin:0 0 8px">${esc(title)}</h3><p style="color:#c8c2b4">${text.map(esc).join('<br>')}</p>
      <div style="display:flex;flex-direction:column;gap:8px">${options.map((o) => `<button class="btn ghost" data-choice="${esc(o.id)}" style="text-align:left">${esc(o.label)}</button>`).join('')}</div></div>`;
    el.addEventListener('click', (e) => { const c = e.target.dataset?.choice; if (c) { el.remove(); resolve(c); } });
    document.body.appendChild(el);
  });
}

export async function resolveBoot(saves, boot) {
  if (boot.status === 'needsChoice') {
    const c = await askChoice('Salvataggio danneggiato', [...boot.notes, 'Scegli come continuare: nessun dato verrà cancellato.'], boot.options);
    const r = saves.resolve(c);
    return { ...r, notes: [...boot.notes.filter((n) => !/danneggiato/.test(n)), ...r.notes] };
  }
  if (boot.status === 'incompatible') {
    await askChoice('Salvataggio di una versione più recente', boot.notes, [{ id: 'memory', label: 'Continua senza salvare (il salvataggio resta intatto)' }]);
    return boot;
  }
  return boot;
}
