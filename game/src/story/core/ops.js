// Operazioni asincrone (dialoghi, cinematiche) con identità e annullamento.
// Ogni cambio di missione/passo incrementa l'epoca e annulla le operazioni in corso: un risultato
// arrivato in ritardo da un'operazione superata non può più modificare lo stato.
export class OpTracker {
  constructor() { this.seq = 0; this.epoch = 0; this.live = new Map(); }
  bump(reason = 'superata') { this.epoch++; for (const op of this.live.values()) op.ctrl.abort(reason); this.live.clear(); }
  begin(kind, scope) {
    const ctrl = new AbortController();
    const op = { id: `op${++this.seq}`, kind, scope, epoch: this.epoch, ctrl, signal: ctrl.signal };
    this.live.set(op.id, op);
    return op;
  }
  isCurrent(op) { return op.epoch === this.epoch && this.live.has(op.id) && !op.signal.aborted; }
  end(op) { this.live.delete(op.id); }
}
