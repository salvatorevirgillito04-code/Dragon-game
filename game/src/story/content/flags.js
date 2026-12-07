// Flag e variabili narrative dichiarati. Un flag non dichiarato è un errore del validatore.
// kind: 'legacy' (impostato dalla migrazione dei salvataggi) · 'capability' · 'story' · 'choice'
export const FLAGS = [
  { id: 'legacy.veteran', kind: 'legacy', desc: 'Salvataggio v1 con m1.1 completata: mantiene Brace e volo (decisione A)' },
  { id: 'brace.met', kind: 'capability', desc: 'Arin ha incontrato Brace' },
  { id: 'brace.bonded', kind: 'capability', desc: 'Il legame è nato: Brace segue Arin' },
  { id: 'cap.flight.scripted', kind: 'capability', desc: 'Volo consentito nei passi di missione che lo prevedono' },
  { id: 'cap.flight.free', kind: 'capability', desc: 'Volo libero sbloccato dalla storia' },
];
export const VARS = [
  { id: 'trust', initial: 0, min: 0, max: 100, desc: 'Fiducia di Brace verso Arin' },
];
