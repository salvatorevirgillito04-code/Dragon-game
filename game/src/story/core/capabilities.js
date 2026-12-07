// Capacità del giocatore DERIVATE dai flag narrativi (mai salvate come verità a sé).
// La logica di gioco (ground.js, flight.js) le leggerà in F1.3/F1.5; qui si decide soltanto.
export const CAP_FLAGS = {
  veteran: 'legacy.veteran',        // salvataggio v1 con m1.1 completata: tiene Brace e volo
  braceMet: 'brace.met',            // Brace incontrato (visibile nel mondo)
  braceBonded: 'brace.bonded',      // legame nato: Brace segue il giocatore
  flightScripted: 'cap.flight.scripted', // può volare nei passi di missione che lo consentono
  flightFree: 'cap.flight.free',    // volo libero sbloccato dalla storia
};

export function capabilities(flags, { stepAllowsFlight = false } = {}) {
  const f = (k) => !!flags[CAP_FLAGS[k]];
  const vet = f('veteran');
  const freeFlight = vet || f('flightFree');
  const hasBrace = vet || f('braceBonded');
  return {
    veteran: vet,
    braceVisible: vet || f('braceMet') || f('braceBonded'),
    hasBrace,
    freeFlight,
    canFly: hasBrace && (freeFlight || (f('flightScripted') && stepAllowsFlight)),
  };
}
