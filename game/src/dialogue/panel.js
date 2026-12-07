// Pannello del dialogo (DOM). Un solo gesto = una sola azione: si usano soltanto gli eventi pointer
// (niente click né eventi mouse di compatibilità); un'azione vale solo se pointerdown e pointerup dello
// stesso dito avvengono sullo stesso bersaglio del pannello. Due tocchi distinti restano due azioni.
export class DialoguePanel {
  static CHOICE_GUARD = 300;
  // el: contenitore #dlg; act(kind, { at, step, choice, source }) -> azione per la sessione
  constructor(el, act) {
    this.el = el; this.act = act; this.view = null; this.downs = new Map(); this.shownAt = 0; this.shownFrames = 0; this.ignored = 0; this._tok = 0;
    this.abort = new AbortController();
    const sig = { signal: this.abort.signal };
    el.innerHTML = '<div class="dlg-x" data-k="close" role="button" aria-label="Chiudi">✕</div>'
      + '<div class="dlg-name"></div><div class="dlg-text"></div><div class="dlg-choices"></div>'
      + '<div class="dlg-next" data-k="advance"></div>';
    this.$name = el.querySelector('.dlg-name'); this.$text = el.querySelector('.dlg-text');
    this.$choices = el.querySelector('.dlg-choices'); this.$next = el.querySelector('.dlg-next');
    // bersaglio sotto il dito: con il touch pointerup arriva sempre all'elemento del pointerdown (cattura implicita),
    // quindi al rilascio si guarda il punto reale; fuori dal pannello = nessuna azione
    const target = (e, atPoint = false) => {
      const hit = atPoint && typeof document.elementFromPoint === 'function' ? document.elementFromPoint(e.clientX, e.clientY) : e.target;
      if (atPoint && !hit?.closest?.('#' + el.id)) return { k: 'fuori', choice: null };
      const t = hit?.closest?.('[data-k]');
      if (t) return { k: t.dataset.k, choice: t.dataset.c ?? null };
      // il resto del pannello: avanza solo se non ci sono scelte
      return { k: 'advance', choice: null };
    };
    el.addEventListener('pointerdown', (e) => {
      if (!this.view) return;
      e.preventDefault(); e.stopPropagation();
      const tg = target(e);
      // le scelte compaiono allargando il pannello: un tocco partito prima che fossero visibili da CHOICE_GUARD ms
      // (es. un secondo tocco rapido su "continua") non seleziona una scelta per errore
      if (tg.k === 'choice' && (performance.now() - this.shownAt < DialoguePanel.CHOICE_GUARD || this.shownFrames < 2)) { this.ignored++; return; }
      this.downs.set(e.pointerId, { ...tg, step: this.view.step, x: e.clientX, y: e.clientY });
    }, { passive: false, ...sig });
    el.addEventListener('pointerup', (e) => {
      const d = this.downs.get(e.pointerId); this.downs.delete(e.pointerId);
      e.preventDefault(); e.stopPropagation();
      if (!d || !this.view) return;
      if (Math.hypot(e.clientX - d.x, e.clientY - d.y) > 12) return; // trascinamento, non un tocco
      const u = target(e, true); if (u.k !== d.k || u.choice !== d.choice) return; // il dito è uscito dal bersaglio
      const src = e.pointerType || 'pointer';
      if (d.k === 'close') this.act('close', { at: e.timeStamp, source: src });
      else if (d.k === 'choice') this.act('choose', { at: e.timeStamp, step: d.step, choice: d.choice, source: src });
      else this.act('advance', { at: e.timeStamp, step: d.step, source: src });
    }, { passive: false, ...sig });
    el.addEventListener('pointercancel', (e) => this.downs.delete(e.pointerId), sig);
    // niente menu contestuale né selezione del testo con la pressione lunga
    el.addEventListener('contextmenu', (e) => e.preventDefault(), sig);
  }

  show(view) {
    this.view = view; this.shownAt = performance.now();
    // ...e solo dopo che la battuta con le scelte è stata disegnata almeno due volte (anche a pochi fotogrammi al secondo)
    const tok = ++this._tok; this.shownFrames = 0;
    const f = () => { if (tok !== this._tok) return; if (++this.shownFrames < 2) requestAnimationFrame(f); };
    requestAnimationFrame(f);
    this.$name.textContent = view.speaker || '';
    this.$name.classList.toggle('arin', view.speakerId === 'arin');
    this.$text.textContent = view.text;
    this.$choices.replaceChildren(...view.choices.map((c) => {
      const d = document.createElement('div'); d.className = 'dlg-choice'; d.dataset.k = 'choice'; d.dataset.c = c.id;
      d.setAttribute('role', 'button'); d.textContent = `${c.n}. ${c.text}`; return d;
    }));
    this.$next.textContent = view.choices.length ? '' : (view.last ? 'Fine ▸' : 'Continua ▸');
    this.$next.style.display = view.choices.length ? 'none' : '';
    this.el.classList.add('on');
    document.body.classList.add('dialog');
  }
  hide() {
    this.view = null; this.downs.clear();
    this.el.classList.remove('on');
    document.body.classList.remove('dialog');
  }
  dispose() { this.hide(); this.abort.abort(); this.el.innerHTML = ''; }
}
