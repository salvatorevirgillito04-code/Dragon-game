# Architettura narrativa — "Il patto delle ali" (F1.1)

Nucleo in `game/src/story/`. **Non è ancora collegato al gioco**: `questsys.js` e `data/quests.js` restano la fonte attiva fino a F1.5.
Test: `node --test 'tests/story/*.test.mjs'`.

## Fonti di verità
| Dato | Fonte unica | Note |
|---|---|---|
| Progresso narrativo (completate, attiva, passo, checkpoint, flag, variabili, ledger) | `StoryState` (`core/state.js`) | solo JSON; nessun riferimento a Three.js o al gioco |
| Livelli, PE, monete, materiali, città, drago, uova, torri | `GameState` (`state.js`) | il nucleo li tocca solo tramite l'outbox delle ricompense |
| Capacità (Brace, volo guidato, volo libero) | **derivate** dai flag (`core/capabilities.js`) | mai salvate a parte |
| Contenuti (missioni, atti, personaggi, dialoghi) | registro immutabile (`core/registry.js`) caricato dal manifest | versione propria `CONTENT_VERSION` |

## Priorità al caricamento (F1.2 le implementa in quest'ordine)
1. Migrazione dello schema (`STORY_SCHEMA`, catena di migrazioni; uno schema più recente non viene mai toccato).
2. Migrazione del salvataggio v1 (decisione A: chi ha completato m1.1 riceve `legacy.veteran`; gli altri iniziano la nuova storia senza Brace, conservando livelli e risorse).
3. Riparazione (`core/repair.js`): ricostruisce solo i valori mancanti degli effetti di stato, sistema la missione attiva.
4. Ripresa del director (`resume()`).
In caso di conflitto vince: completate > flag registrati > flag ricostruibili. La riparazione **aggiunge, non sovrascrive**.

## Transizioni consentite (`core/transitions.js`)
- Missione: `available → active`, `active → available` (abbandono), `active → completed`. `locked` è derivato; da `completed` non si esce.
- Passo: `enter → run`, `run → done | failed`, `failed → enter`.
- Una sola missione attiva: avviarne un'altra riporta la precedente a `available` nello stesso commit.

## Effetti (`core/effects.js`)
| Classe | Tipi | Ledger | Riparazione |
|---|---|---|---|
| stato (ricostruibile) | `setFlag`, `clearFlag` (lascia `false`), `setVar` | no | sì, solo se il valore manca |
| incrementale | `addVar` | sì, una volta per chiave e per run | mai |
| ricompensa | `grant` | sì, una volta per chiave per sempre | mai |

Chiavi: `R|<scope>#<effetto>` e `I|<run>|<scope>#<effetto>`; scope = `mission:<id>[/<passo>]` o `dialogue:<id>/<nodo>`.

## Atomicità (contratto in `story/port.js`)
Ogni avanzamento è una transazione su una copia dello stato (`core/tx.js`). Il risultato `{ story, outbox }` va a `port.commit()`:
`true` = stato e TUTTE le ricompense adottati insieme e salvati in un unico documento; `false` = nulla applicato.
Il director adotta il nuovo stato solo dopo `true`; altrimenti il passo resta in corso e riprova.

## Operazioni asincrone (`core/ops.js`)
Dialoghi e cinematiche ricevono un id e un `AbortSignal`. Ogni cambio di missione o passo incrementa l'epoca e annulla le operazioni in corso; un risultato obsoleto viene scartato senza toccare lo stato.

## Identificatori
Missioni, passi, nodi di dialogo, scelte ed effetti hanno id stabili (`core/ids.js`). Lo stato salva `stepId`, mai indici.
Se un aggiornamento dei contenuti rimuove un passo, la riparazione riprende dal checkpoint o dal primo passo.

## Estendibilità
- Nuovi contenuti: un pacchetto in `content/manifest.js` (o `extraPacks`), nessuna modifica al motore.
- Nuovi tipi di passo: un oggetto `{ type, validate, enter, update, exit, objective, save, restore, failPolicy }` registrato con `registerStepType`.
- Il validatore (`core/validate.js`) controlla id, riferimenti, condizioni, effetti, tipi di passo, dialoghi (nodi irraggiungibili, cicli senza uscita), dipendenze circolari e missioni irraggiungibili.

## Predisposto, non implementato
- **Ripetizione della campagna**: `run: { id, mode }` nello stato. Un nuovo run azzererà completate/attiva/flag di storia mantenendo `GameState`; le ricompense restano non ripetibili (chiave globale), gli incrementi ripartono (chiave per run).
- **Materiale storico** (decisione B): i passi giocabili attuali sono conservati come `legacySteps` con id stabili in `content/missions/legacy.js`, per il riuso nell'Atto I.

## Debito tecnico
- **DT-1 — Validatore e condizioni `not`.** Il controllo delle missioni irraggiungibili considera ogni `{ not: … }` sempre soddisfacibile. Una missione bloccata solo da un `not` impossibile (per esempio `not` di un flag impostato all'avvio e mai spento) non viene segnalata. **Da risolvere prima della validazione definitiva della campagna** (analisi dei flag che possono restare spenti o essere spenti con `clearFlag`).
