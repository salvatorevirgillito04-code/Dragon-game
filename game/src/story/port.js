// GamePort: l'unico punto di contatto tra il nucleo narrativo e il gioco (implementazione vera in F1.2+).
//
// CONTRATTO DI COMMIT (atomicità, punto 1):
//   commit({ story, outbox, reason }) → true | false
//   - true  = il gioco ha ADOTTATO in memoria, insieme e per intero, il nuovo stato narrativo `story`
//             e TUTTE le ricompense in `outbox` (ognuna con la sua chiave di ledger, già scritta in `story.ledger`),
//             e ha scritto (o ritenterà di scrivere) stato narrativo e stato di gioco in UN SOLO salvataggio.
//             Un errore di scrittura non annulla la memoria: il salvataggio successivo li scrive insieme.
//   - false = non è stato applicato NULLA (né stato né ricompense); il director tiene lo stato precedente.
//   Non sono ammessi stati intermedi (stato adottato senza ricompense o viceversa).
//
// ALTRI METODI (facoltativi finché i relativi moduli non esistono):
//   playerPos() → {x,y,z} · phase() → 'walk'|'fly' · applyCapabilities(caps)
//   marker.add(id, spec) / marker.remove(id) · toast(title, text, kind) · sound(name)
//   dialogue.play(id, { signal }) → Promise<{ choices }> · cutscene.play(id, { signal }) → Promise
//   Le operazioni asincrone ricevono un AbortSignal e devono fermarsi quando viene annullato.

// Porta finta per i test: registra i commit e può simulare un rifiuto.
export function createTestPort({ reject = () => false } = {}) {
  const port = {
    commits: [], granted: [], toasts: [],
    commit(res) {
      if (reject(res)) return false;
      port.commits.push(res);
      port.granted.push(...res.outbox);
      return true;
    },
    toast: (...a) => port.toasts.push(a),
    sound() {}, playerPos: () => ({ x: 0, y: 0, z: 0 }), phase: () => 'walk',
  };
  return port;
}
