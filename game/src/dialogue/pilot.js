// Dialogo pilota (F1.4) — SOLO ambiente di prova (?dev=chars). Fuori dal manifest: il registro, la versione
// dei contenuti e i salvataggi non cambiano. Testi provvisori, nessun effetto, nessun flag.
export const PILOT_PACK = {
  id: 'dev-pilot',
  dialogues: [{
    id: 'pilot.gunnar.fucina',
    start: 'saluto',
    nodes: {
      saluto: { speaker: 'gunnar', text: 'Attento alle scintille! Non ti ho mai visto alla fucina.', next: 'arin' },
      arin: { speaker: 'arin', text: 'Sono Arin. Stavo solo guardando.', next: 'offerta' },
      offerta: { speaker: 'gunnar', text: 'Guardare non costa niente. Ti serve qualcosa?', choices: [
        { id: 'chiedi', text: 'Che cosa stai forgiando?', next: 'lavoro' },
        { id: 'saluta', text: 'Niente, grazie.', next: 'congedo' },
      ] },
      lavoro: { speaker: 'gunnar', text: 'Ferri per le stalle. Niente di speciale, per ora.', next: null },
      congedo: { speaker: 'gunnar', text: 'Allora lasciami lavorare. Buona giornata.', next: null },
    },
  }],
};

// Quale dialogo apre ciascun personaggio (gli altri restano con il "…" provvisorio di F1.3)
export const PILOT_BY_CHARACTER = { gunnar: 'pilot.gunnar.fucina' };

export const pilotDialogue = (id) => PILOT_PACK.dialogues.find((d) => d.id === id) || null;
