// Transazioni sullo stato narrativo: si lavora su una copia; se la funzione lancia un errore
// lo stato originale resta intatto. Il risultato (stato + outbox delle ricompense) va consegnato
// al gioco con port.commit(), che deve applicarlo in modo atomico (contratto in ../port.js).
export const clone = (o) => JSON.parse(JSON.stringify(o));

export function transact(state, fn, now = Date.now()) {
  const draft = clone(state);
  const tx = { now, outbox: [], events: [] };
  fn(draft, tx);
  draft.rev = (state.rev || 0) + 1;
  return { state: draft, outbox: tx.outbox, events: tx.events };
}
