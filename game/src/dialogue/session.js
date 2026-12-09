// Sessione di dialogo: UNA sola conversazione attiva, input senza doppioni, chiusura unica e pulita.
// Nessuna grafica qui: il pannello (panel.js) è iniettato con show(view) / hide(). Nessuna scrittura
// nello stato narrativo né nei salvataggi.
import { DialogueRunner } from './runner.js';

// Tasti del dialogo (non usati a piedi dal gioco). T NON avanza: è il tasto che apre il dialogo.
export const DIALOG_KEYS = Object.freeze({ advance: ['Space', 'Enter', 'NumpadEnter', 'KeyE'], close: ['Escape'], choices: ['Digit1', 'Digit2', 'Digit3', 'Numpad1', 'Numpad2', 'Numpad3'] });
const MOVE_KEYS = ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'];

export class DialogueSession {
  // resolve(charId) -> dialogo | null; name(speakerId) -> nome mostrato; getState() -> stato narrativo (solo lettura)
  // onEnd(reason): chiamato una volta quando la sessione si chiude da sola (non quando la chiude il gestore dei personaggi)
  // F1.6 — onOpen({ charId, dialogueId }) / onClose({ charId, dialogueId, reason }): notifiche di sola lettura per il
  // passo "Parla" del laboratorio di prova; reason 'finito' = conclusione normale (ultima battuta o scelta finale).
  constructor({ resolve, name, getState, panel, onEnd = null, onOpen = null, onClose = null, now = () => performance.now() }) {
    Object.assign(this, { resolve, name, getState, panel, onEnd, onOpen, onClose, now });
    this.active = null;          // { charId, runner, openedAt }
    this.moveLatch = false;      // dopo la chiusura il movimento riprende solo dopo aver rilasciato i comandi
    this.log = [];               // cronologia per i test: { t, kind, ... }
    this.metrics = { opened: 0, closed: {}, advances: 0, choices: 0, ignored: {} };
  }

  get isOpen() { return !!this.active; }
  get charId() { return this.active?.charId || null; }
  get runner() { return this.active?.runner || null; }

  // Apre il dialogo del personaggio. Restituisce true se aperto (una sola conversazione alla volta).
  open(charId) {
    if (this.active) return this._ignore('già aperto');
    const d = this.resolve(charId); if (!d) return false;
    let runner;
    try { runner = new DialogueRunner(d, this.getState?.()); } catch (e) { this._ignore('dialogo rifiutato'); console.warn(e.message); return false; }
    this.active = { charId, runner, openedAt: this.now() };
    this.metrics.opened++; this._push('open', { charId, node: runner.nodeId });
    this._render();
    try { this.onOpen?.({ charId, dialogueId: d.id }); } catch (e) { console.warn(e); }
    return true;
  }

  // Azioni dall'interfaccia o dalla tastiera. `at` = orario dell'evento: un input nato prima dell'apertura
  // (lo stesso gesto che ha aperto il dialogo) non fa saltare la prima battuta. `step` = battuta su cui è nato.
  action(kind, { at = this.now(), step = null, choice = null, source = '' } = {}) {
    const a = this.active; if (!a) return this._ignore('nessun dialogo');
    if (at < a.openedAt) return this._ignore('input precedente all\'apertura');
    const r = a.runner, exp = step ?? r.step;
    if (kind === 'close') { this.close('chiuso'); return true; }
    let res;
    if (kind === 'advance') {
      if (r.hasChoices) return this._ignore('serve una scelta');
      res = r.advance(exp); if (res.ok) this.metrics.advances++;
    } else if (kind === 'choose') {
      res = r.choose(choice, exp); if (res.ok) this.metrics.choices++;
    } else if (kind === 'chooseIndex') {
      const c = r.choices[choice]; if (!c) return this._ignore('scelta non disponibile');
      res = r.choose(c.id, exp); if (res.ok) this.metrics.choices++;
    } else return this._ignore('azione sconosciuta');
    if (!res.ok) return this._ignore(res.why);
    this._push(kind, { source, node: r.nodeId, done: r.done });
    if (r.done) this.close(r.endedBy === 'errore' ? 'errore' : 'finito'); else this._render();
    return true;
  }

  // Tasto (keydown). Ignora le ripetizioni automatiche.
  key(code, { at = this.now(), repeat = false } = {}) {
    if (!this.active || repeat) return false;
    if (DIALOG_KEYS.close.includes(code)) return this.action('close', { at, source: 'tastiera' });
    if (DIALOG_KEYS.advance.includes(code)) return this.action('advance', { at, source: 'tastiera' });
    const i = DIALOG_KEYS.choices.indexOf(code);
    if (i >= 0) return this.action('chooseIndex', { at, choice: i % 3, source: 'tastiera' });
    return false;
  }

  // Chiusura unica e idempotente: due cause nello stesso fotogramma -> vale la prima, la seconda è ignorata.
  // fromOwner = true quando a chiudere è il gestore dei personaggi (pausa, menu, volo, distanza, rimozione...).
  close(reason, { fromOwner = false } = {}) {
    const a = this.active; if (!a) return false;
    this.active = null;                 // prima di tutto: niente rientri
    this.moveLatch = true;
    this.metrics.closed[reason] = (this.metrics.closed[reason] || 0) + 1;
    this._push('close', { reason, charId: a.charId, fromOwner });
    try { this.panel?.hide(); } catch (e) { console.warn(e); }
    try { this.onClose?.({ charId: a.charId, dialogueId: a.runner.d.id, reason }); } catch (e) { console.warn(e); }
    if (!fromOwner) this.onEnd?.(reason, a.charId);
    return true;
  }

  // Il movimento di Arin è sospeso durante il dialogo e, dopo la chiusura, finché i comandi di movimento
  // tenuti premuti prima o durante il dialogo non vengono rilasciati (nessun input trasferito al gioco).
  blocksMove(input) {
    if (this.active) return true;
    if (!this.moveLatch) return false;
    const held = MOVE_KEYS.some((k) => input.keys.has(k)) || input.touch.active;
    if (!held) this.moveLatch = false;
    return held;
  }

  _render() {
    const r = this.active.runner;
    this.panel?.show({
      speaker: r.speaker ? this.name(r.speaker) : '', speakerId: r.speaker, text: r.text, step: r.step,
      choices: r.choices.map((c, i) => ({ id: c.id, text: c.text, n: i + 1 })), last: r.isLast,
    });
  }
  _ignore(why) { this.metrics.ignored[why] = (this.metrics.ignored[why] || 0) + 1; return false; }
  _push(kind, data) { this.log.push({ t: this.now(), kind, ...data }); if (this.log.length > 200) this.log.shift(); }
}
