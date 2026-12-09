// Collegamento del motore dialoghi al gioco (F1.4, solo con l'interruttore di sviluppo).
// Personaggi (chars/manager.js) -> apertura; sessione -> chiusura e rilascio dell'interazione.
// Director scollegato: nessun effetto, nessuna scrittura nello stato narrativo o nei salvataggi.
import { DialogueSession } from './session.js';
import { DialoguePanel } from './panel.js';
import { PILOT_BY_CHARACTER, pilotDialogue } from './pilot.js';
import { CHARACTERS } from '../story/content/characters.js';

const NAMES = Object.fromEntries(CHARACTERS.map((c) => [c.id, c.name]));

// talk (facoltativo, F1.6): { opened(info), closed(info) } — registro di sola lettura del laboratorio di prova
export function createDialogue({ chars, panelEl, canvas, getState, dev = true, talk = null }) {
  let session = null;
  const panel = new DialoguePanel(panelEl, (kind, o) => session.action(kind, o));
  session = new DialogueSession({
    resolve: (id) => { const d = PILOT_BY_CHARACTER[id]; return d ? pilotDialogue(d) : null; },
    name: (id) => (id === 'arin' || !dev ? NAMES[id] || id : `[prova] ${NAMES[id] || id}`),
    getState, panel,
    onOpen: talk ? (i) => talk.opened(i) : null, onClose: talk ? (i) => talk.closed(i) : null,
    // la sessione si chiude da sola (fine, ✕, Esc, Indietro, focus perso): rilascia l'interazione del personaggio
    onEnd: (reason, charId) => { if (chars.active === charId) chars.endInteraction(`dialogo: ${reason}`); },
  });
  // il gestore dei personaggi apre il dialogo (T, PARLA, tocco) e lo chiude (pausa, menu, volo, distanza, rimozione...)
  chars.hooks.interactStart = ({ id }) => session.open(id);
  chars.hooks.interactEnd = ({ reason }) => { session.close(reason, { fromOwner: true }); };

  const abort = new AbortController(), sig = { signal: abort.signal };
  addEventListener('keydown', (e) => {
    if (!session.isOpen || e.target?.tagName === 'INPUT') return;
    if (session.key(e.code, { at: e.timeStamp, repeat: e.repeat })) e.preventDefault();
  }, sig);
  // perdita di focus o app in background: il dialogo si chiude (nessun dito o tasto "rimasto premuto")
  addEventListener('blur', () => session.close('focus perso'), sig);
  document.addEventListener('visibilitychange', () => { if (document.hidden) session.close('app in background'); }, sig);
  // computer con puntatore bloccato: il clic sinistro avanza (il pannello non è cliccabile con il cursore nascosto)
  let mdown = null;
  canvas.addEventListener('pointerdown', (e) => {
    if (session.isOpen && e.pointerType === 'mouse' && e.button === 0 && document.pointerLockElement === canvas) mdown = { id: e.pointerId, step: session.runner.step };
  }, sig);
  canvas.addEventListener('pointerup', (e) => {
    const d = mdown; mdown = null;
    if (d && d.id === e.pointerId && session.isOpen) session.action('advance', { at: e.timeStamp, step: d.step, source: 'mouse' });
  }, sig);

  return {
    session, panel,
    get active() { return session.isOpen; },
    blocksMove: (input) => session.blocksMove(input),
    // tasto Indietro di Android: chiude il dialogo (true = gestito)
    back: () => session.close('indietro'),
    dispose() { session.close('rimosso'); abort.abort(); panel.dispose(); chars.hooks.interactStart = chars.hooks.interactEnd = null; },
  };
}
