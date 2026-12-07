# Architettura narrativa — "Il patto delle ali" (F1.1–F1.4)

Nucleo in `game/src/story/`. **Non è ancora collegato al gioco**: `questsys.js` e `data/quests.js` restano la fonte attiva fino a F1.5.
Test: vedi `docs/TEST.md`.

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

## Salvataggi (F1.2) — `game/src/save/`
| Chiave | Contenuto | Regola |
|---|---|---|
| `vaelmar-save-v1` | salvataggio originale 0.8.x | mai scritto né cancellato |
| `vaelmar-v1-archive` | `{ raw, checksum, archivedAt }` | scritto una volta, solo dopo il primo v2 verificato; mai sovrascritto |
| `vaelmar-save-v2.a` / `.b` | involucro v2 (`envelope.js`) | scrittura alternata, rilettura di verifica |
| `vaelmar-save-v2.backup.<ora>` | copie di sicurezza (nuova partita, prima di un ripristino) | massimo 3; eliminazione solo dal giocatore |
| `vaelmar-save-v2.quarantine.<ora>.<slot>` | slot danneggiati messi da parte | massimo 3; eliminazione solo dal giocatore |

- **Involucro:** `{ format, fmt, meta: { seq, savedAt, app, kind, schemas: { game, story }, contentVersion, origin, size }, checksum, payload }`.
  Il checksum FNV-1a copre formato, versione del formato, tutti i metadati e il payload. Rileva corruzioni accidentali, **non** è una protezione crittografica.
- **Documento unico** `{ game, story }`: progressione, risorse, ricompense, checkpoint e ledger si scrivono con una sola `setItem`.
- **Caricamento:** slot valido con seq più alto → l'altro slot valido → senza danni: migrazione v1 o partita nuova → con danni (o archivio senza v2): **scelta del giocatore** (v1, archivio, copie, nuova, annulla).
  Formato o schema futuro → **sola lettura**, nessuna scrittura (non trattato come assente).
- **Scrittura:** uno slot danneggiato o in conflitto va in quarantena prima del riuso; se la quarantena non riesce, non viene toccato e il salvataggio non avviene (avviso).
  Rilettura diversa = scrittura non riuscita, salvo che il contenuto riletto sia valido e identico.
- **Transazioni narrative** (`storyhost.js`, non ancora collegato): ricompense applicate a una copia dello stato, notifiche raccolte; adozione solo dopo la scrittura verificata. Un fallimento lascia la memoria invariata: il director ripete partendo da essa, quindi nessuna ricompensa doppia.
  Autosalvataggio e transazioni sono distinti (`kind: 'autosave' | 'transaction'`).
- **Fino a F1.5** `game.completed/active` restano la fonte di verità; `save/sync.js` copia a ogni salvataggio le missioni completate nel motore storico in `story`, segnando la ricompensa nel ledger. Completare m1.1 nel motore storico equivale alla condizione della decisione A (capacità conservate).
- **Nuova partita:** copia verificata dello stato corrente, poi partita nuova; senza copia valida (spazio, limite di 3) l'operazione è annullata.
  **Ripristino:** prima una copia dello stato corrente; se le copie superano il limite, quella ripristinata viene spostata (eliminata solo dopo che il suo contenuto è verificato nei salvataggi principali).

### Transazioni ambigue (C1)
Ogni scrittura porta un id stabile `meta.tx` (sessione.contatore). Se `set()` riesce ma la rilettura fallisce o non
coincide, la scrittura è **in sospeso**: il gestore blocca ogni autosalvataggio, transazione, nuova partita e
ripristino (`error: 'pending'`) e non scrive nulla finché `reconcile()` non decide, rileggendo lo slot, cosa
caricherebbe un riavvio: *persistita* (stesso tx e stesso payload), *non persistita* (documento valido diverso
subito; slot vuoto o illeggibile dopo due letture riuscite consecutive) o *indeterminata* (lettura impossibile:
resta tutto bloccato). La riconciliazione non scrive mai. Una transazione persistita resta in sospeso finché l'host
non la adotta: le sue ricompense si applicano allo stato **corrente** in memoria (si conservano i progressi fatti
nel frattempo), poi `ackPending`; il director riceve lo stato adottato al suo commit successivo (`{ ok, adopt }`)
e non riapplica nulla. Non persistita: si scarta, il director la ripete dallo stato in memoria (mai adottata).
Test: `tests/save/reconcile.test.mjs`.

## Personaggi principali (F1.3) — `game/src/chars/`
Strati separati: **identità** (`story/content/characters.js` + `chars/registry.js`: id stabili, tipo protagonista/drago/umano/creatura,
modello provvisorio) · **presenza** (`presence.js`, pura: chi esiste in base allo stato narrativo, sola lettura) · **autorità**
(`brain.js`, pura) · **attività** (`activities.js`, pura: punti del villaggio e programmi) · **navigazione** (`nav.js`, pura) ·
**interazione** (`interact.js`, pura) · **orchestrazione e grafica** (`manager.js`). Nessuna scrittura nello stato di gioco, nello
stato narrativo o nei salvataggi; nessuna modifica a `npcs.js` (abitanti anonimi) né a `ground.js` (Arin e Brace).

- **Interruttore di sviluppo** (`devflag.js`): spento di default; acceso solo senza build (`APP_VERSION` = `dev`) e con `?dev=chars`.
  Nell'APK è sempre spento. Non viene salvato. Fino all'introduzione narrativa (F1.4+) Gunnar, Dagna, Hakon e Ilse esistono solo così;
  Edric, Morven, Seren e Ytharis non hanno presenza.
- **Autorità (una sola per personaggio)**: `scripted` (controllo narrativo, futuro) > `safety` (posizione non valida, blocco) >
  `interact` > `activity` > `idle`. I livelli inferiori restano sospesi e riprendono al rilascio (il programma non si perde).
- **Movimento**: solo su terreno percorribile (quota ≥ 4 m, niente acqua, pendenza ≤ 0,9, fuori dai collider degli edifici,
  entro 420 m dal centro di Corvaldo). Percorso impossibile → si passa al passo successivo; tutti impossibili → sosta di 10 s e nuovo
  tentativo. Blocco (avanzamento < 0,6 m in 2,5 s, 3 volte) → `safety`: riposizionamento solo se il personaggio **e** il punto d'arrivo
  sono fuori visuale; in vista si ferma e cambia attività. Nessuna garanzia di sblocco a tempo.
- **Prima comparsa** solo fuori visuale o oltre 200 m; se la telecamera continua a inquadrarlo, compare comunque dopo 3 s (un personaggio necessario non resta mai nascosto). Sospensione oltre 600 m (nessuna logica né grafica).
- **Vincoli trasversali** (valgono anche per le fasi successive, dialoghi e narrativa compresi): nessuna posizione dentro edifici, ostacoli o acqua non camminabile; nessun teletrasporto in vista. Alla rimozione si liberano solo le risorse proprie della copia (scheletro, etichetta): geometrie, materiali e texture dei modelli sono condivisi e restano.
- **Interazione provvisoria**: PARLA (touch, al posto di FUOCO quando si è a piedi) o T (PC) entro 6 m; tocco diretto sul personaggio
  entro 8 m (solo tocco breve < 280 ms, < 12 px, un dito, joystick e pulsanti fermi). Distanza, linea di vista e disponibilità
  verificate di nuovo all'avvio. Una interazione alla volta. Il personaggio si ferma, si gira verso Arin e mostra "…" per 3 s;
  termina allontanandosi oltre 9 m, perdendo la visuale, aprendo il menu, risalendo sul drago, lasciando Corvaldo, alla rimozione del
  personaggio o se subentra il controllo narrativo.
- **Telefono**: decisioni a 10/4/2/1 Hz secondo la distanza (60/160/260 m), animazioni solo entro 140 m e al massimo 8/12/16
  personaggi animati (bassa/media/alta), ombre entro 90 m e non in qualità bassa, modelli condivisi (cache + clone dello scheletro,
  scheletro liberato alla rimozione), metriche in `game.chars.metrics`.

## Motore dialoghi (F1.4) — `game/src/dialogue/`

Solo con l'interruttore di sviluppo (`?dev=chars`, mai nell'APK). Director scollegato: nessun effetto, nessuna ricompensa, nessuna scrittura nello stato narrativo o nei salvataggi.

- **Formato e validazione**: quelli del registro (`{ id, start, nodes }`, `next` oppure `choices`), controllati da `core/validate.js`. `runner.js` (logica pura) rifiuta i dialoghi con `effects` finché il director è scollegato e legge le condizioni su una copia congelata dello stato.
- **Pilota** (`pilot.js`): Gunnar a Corvaldo, 5 nodi, una scelta, testi provvisori. **Fuori dal manifest**: registro, `CONTENT_VERSION` e salvataggi invariati. Gli altri personaggi mantengono il "…" provvisorio di F1.3.
- **Sessione** (`session.js`): una sola conversazione; chiusura unica e idempotente (due cause insieme: vale la prima). Apertura da T, PARLA o tocco tramite l'aggancio `interactStart`; il gestore dei personaggi trattiene l'interazione (`held`) finché il dialogo è aperto.
- **Input**: solo eventi pointer nel pannello (un gesto = un'azione; due tocchi = due azioni; trascinamento > 12 px = nessuna azione; rilascio fuori dal pannello = nessuna azione); una scelta comparsa da meno di 300 ms (o non ancora disegnata due volte) non si prende per errore. Tastiera: Spazio/Invio/E avanti, 1–3 scelte, Esc chiude; ripetizione automatica ignorata; T non avanza. Mouse bloccato sul gioco: il clic avanza, le scelte con 1–3.
- **Chiusure**: fine, ✕, Esc, Indietro (Android), menu/pausa, volo, distanza, perdita di visuale, priorità superiore, rimozione del personaggio, perdita di focus (`blur`) e app in background (`visibilitychange`, causa distinta).
- **Durante e dopo**: Arin fermo (la telecamera no), G disattivato; dopo la chiusura i comandi di movimento tenuti premuti non passano al gioco finché non vengono rilasciati.
- **Fumetto/nome**: durante l'interazione il nome sopra il personaggio è nascosto e il "…" prende il suo posto; con il dialogo aperto il "…" non c'è (il nome è nel pannello).

## Debito tecnico
- **DT-1 — Validatore e condizioni `not`.** Il controllo delle missioni irraggiungibili considera ogni `{ not: … }` sempre soddisfacibile. Una missione bloccata solo da un `not` impossibile (per esempio `not` di un flag impostato all'avvio e mai spento) non viene segnalata. **Da risolvere prima della validazione definitiva della campagna** (analisi dei flag che possono restare spenti o essere spenti con `clearFlag`).
- **DT-2 — Test Android reali mancanti.** Chiusura forzata, sospensione e riapertura sono verificate solo in simulazione e nel browser. Nessuna garanzia sulla perdita massima di dati finché non si prova su telefono (F1.7).
- **DT-3 — Limite delle quarantene.** Con 3 salvataggi danneggiati già conservati, un quarto slot danneggiato blocca il salvataggio finché il giocatore non le elimina da Opzioni. Raro, ma da rivedere con dati reali.
- **DT-4 — Versione dell'app. RISOLTO (C3).** `APP_VERSION` viene da `VERSION_NAME` di `android/build.sh` (esbuild `--define:__APP_VERSION__`); senza build vale `dev`.
- **DT-5 — Script di test nel browser. RISOLTO (C2).** In `tests/browser/`, comandi in `docs/TEST.md`.
- **DT-6 — Notifiche durante l'adozione di transazioni riconciliate.** Se il director deve adottare uno stato persistito di una transazione diversa dalla sua (`{ ok: false, adopt }`), gli eventi narrativi di quella transazione non vengono emessi. Lo stato resta corretto. **Da risolvere prima dell'attivazione del director.**
- **DT-7 — Prova di "non persistita".** Due letture riuscite consecutive di uno slot vuoto o illeggibile vengono considerate prova che la transazione non è persistita; con un archivio che restituisce letture incoerenti questo non è dimostrato. **Da verificare e risolvere prima dell'attivazione del director.**
- **DT-8 — Animazioni e aspetto provvisori (F1.3).** I modelli hanno solo `idle` e `walk`: il lavoro è simulato con piccole variazioni procedurali (inclinazione e rotazione del busto). I quattro personaggi usano gli stessi modelli degli abitanti anonimi e si distinguono solo per l'etichetta di prova. Da sostituire con asset definitivi (previa autorizzazione dei crediti).
- **DT-9 — Ostacoli circolari (F1.3).** Navigazione e collisioni usano i cerchi degli edifici già esistenti (come Arin e gli abitanti anonimi): gli angoli degli edifici rettangolari possono essere sfiorati visivamente. La deviazione attorno agli ostacoli è semplice (profondità 3); in un villaggio più fitto servirà una griglia o un grafo di percorsi.
- **DT-10 — Abitanti anonimi e personaggi non si evitano a vicenda (F1.3).** Per lasciare invariato il comportamento degli anonimi (`npcs.js` non modificato) le due popolazioni possono compenetrarsi tra loro.
- **DT-11 — Prestazioni solo nel browser (F1.3).** Le misure comparative sono fatte con Chromium headless e grafica software; nessun dato su telefono reale fino a F1.7.
- **DT-12 — Comparsa di riserva visibile (F1.3).** Se un personaggio viene inquadrato da vicino prima di essere apparso, dopo 3 s compare di colpo. Raro (caricamento o salto vicino a lui); da sostituire con una dissolvenza quando i materiali saranno per copia.
- **DT-13 — Dialoghi: prova su telefono mancante (F1.4).** Tasto Indietro reale, latenza del tocco, leggibilità del pannello e margini dello schermo sono verificati solo nel browser (Indietro simulato chiamando `onBack`). Da provare in F1.7.
- **DT-14 — Esc con il mouse bloccato (F1.4).** Su computer, con il puntatore bloccato, il primo Esc può essere consumato dal browser per sbloccarlo; potrebbe servire un secondo Esc per chiudere il dialogo (✕ ed E/Invio funzionano). Da verificare a mano su Chrome e Firefox.
- **DT-15 — Blocco del movimento dopo una chiusura in volo (F1.4).** Il controllo "comandi rilasciati" gira solo a piedi: se il dialogo si chiude perché si sale sul drago, resta armato fino al ritorno a terra (blocca solo se i tasti sono ancora tenuti). Effetto trascurabile.

