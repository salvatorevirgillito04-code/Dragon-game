# Riferimento di collaudo della mappa

Misure ripetibili della mappa **attuale**, da usare come base per la revisione della mappa narrativa.
Non cambiano il gioco. Non sono un collaudo Android.

| Comando | Cosa fa |
|---|---|
| `node --test 'tests/map/*.test.mjs'` | Istantanea (A) e vincoli futuri (B) |
| `node tests/map/measure.mjs` | Stampa le misure in JSON |
| `node tests/map/measure.mjs --write` | Riscrive `baseline.json` — **solo dopo l'approvazione** di una nuova mappa |
| `node tests/map/runtime.cjs` | Partenza e risveglio effettivi nel browser (Chromium headless, profilo temporaneo) |
| `node tests/browser/chars-perf.cjs` | Prestazioni di base (scenario A = gioco normale), grafica software |

## Due gruppi distinti
- **A — istantanea** (`baseline.json`): dimensioni, aree (griglia 50 m, margine contro 25 m), quote,
  punti, tratte, percorsi, attraversamenti, partenza e risveglio, coordinate degli oggetti, difetti attuali.
  Fallisce **apposta** quando la mappa cambia.
- **B — vincoli futuri**: devono restare veri anche con la nuova mappa.
  - ID e ordine delle missioni; le nove giocabili con le stesse ricompense e lo stesso tipo di passi.
  - Uova, torri, isole ed edifici: stesso numero e ordine (sono salvati per indice). Le coordinate possono cambiare.
  - Nomi delle regioni.
  - Validatore `game/tools/validate.mjs` a OK.
  - Fixture sintetiche v1/v2 di `tests/save/helpers.mjs` migrate senza perdite.

## Cosa NON è un requisito
`difetti_attuali` in `baseline.json` (faro in acqua, partenza in volo, nessun guado fuori dai Picchi,
circa 1 km di mare vuoto prima del confine) è **documentazione**: la mappa nuova deve poterli correggere.

## Limiti
- I tempi sono **stime** in linea d'aria alle velocità dichiarate nel codice: niente ostacoli, salite o accelerazioni.
- Attraversamenti a piedi:
  - "geometria" = esiste una fascia asciutta attraverso il fiume;
  - "nav Arin" = regola di `ground.js` simulata di corsa ogni 250 m;
  - "nav personaggi" = `chars/nav.js`, limitata all'area del villaggio.
- Partenza, risveglio, faro e velocità si leggono dai sorgenti con espressioni regolari. Se il codice cambia
  forma, `measure.mjs` si ferma con un messaggio chiaro invece di misurare il valore sbagliato.
