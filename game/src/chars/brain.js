// Autorità di controllo di un personaggio. Una sola autorità alla volta: il livello attivo più prioritario.
// scripted (narrativa, futura) > safety (sicurezza: blocco, posizione non valida) > interact > activity > idle.
// I livelli inferiori restano "sospesi" (non persi) e riprendono quando quelli superiori rilasciano.
export const PRIORITY = Object.freeze({ scripted: 100, safety: 80, interact: 60, activity: 40, idle: 0 });

export class Brain {
  constructor() { this.claims = new Map(); this.changes = 0; this._owner = 'idle'; }
  claim(layer, data = {}) {
    if (!(layer in PRIORITY) || layer === 'idle') throw new Error(`livello sconosciuto: ${layer}`);
    this.claims.set(layer, data); this._recompute(); return this._owner === layer;
  }
  release(layer) { const had = this.claims.delete(layer); if (had) this._recompute(); return had; }
  has(layer) { return this.claims.has(layer); }
  data(layer) { return this.claims.get(layer); }
  get owner() { return this._owner; }
  // vincerebbe una richiesta di questo livello?
  wouldWin(layer) { return PRIORITY[layer] > PRIORITY[this._owner]; }
  _recompute() {
    let best = 'idle';
    for (const k of this.claims.keys()) if (PRIORITY[k] > PRIORITY[best]) best = k;
    if (best !== this._owner) { this._owner = best; this.changes++; }
  }
}
