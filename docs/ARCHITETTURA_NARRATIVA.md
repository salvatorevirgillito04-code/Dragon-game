# Architettura narrativa — "Il patto delle ali" (F1.1–F1.6)

Nucleo in `game/src/story/`. Dal F1.5 le missioni del gioco girano sul director tramite `questsys.js` (adattatore);
`data/quests.js` resta la fonte dei dati (testi, passi, ricompense) da cui il registro è costruito.
Test: vedi `docs/TEST.md`.

## Fonti di verità
| Dato | Fonte unica | Note |
|---|---|---|
| Progresso narrativo (completate, attiva, passo, checkpoint, flag, variabili, ledger) | `StoryState` (`core/state.js`) | solo JSON; nessun riferimento a Three.js o al gioco. Dal F1.5 anche per le missioni del gioco: `game.completed/active` sono uno specchio derivato |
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
- **Fino a F1.4** `game.completed/active` erano la fonte di verità; `save/sync.js` copia le missioni completate nel motore storico in `story`, segnando la ricompensa nel ledger (resta come passo di migrazione, idempotente). Completare m1.1 equivale alla condizione della decisione A (capacità conservate). **Dal F1.5** vedi la sezione F1.5.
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

## Motore missioni sul director (F1.5)

- **Adattatore**: `questsys.js` = segnalini 3D (anelli, colonna di luce, cristalli) + `questcore.js` (logica, senza grafica). Interfaccia invariata per `main.js`, `ui.js` e `quests.cjs`: `start`, `abandon`, `isDone`, `isUnlocked`, `isPlayable`, `objective`, `update`, `checkGlobal`, `complete`, `beginStep` (morte), `quest`, `step`, `st`, `byId`. Non più pubblici (erano interni): `nextStep`, `refreshRings`, `clear`. `complete(q)` vale solo per le missioni a completamento globale (uova, torri): le altre si completano solo con i loro passi. `start` di una missione bloccata restituisce `false` (l'interfaccia la offre solo se sbloccata).
- **Tipi di passo** in `story/steps/`, un file ciascuno, puri: `rings`, `reach`, `altitude`, `collect` (punti o gruppo `eggs`), `destroy`; `timeLimit` comune (avviso "Tempo scaduto!", passo ripetuto). Il gioco si raggiunge solo dalla porta: `playerPos`, `marker.add/update/remove`, `sound`, `toast`, `fx`, `world.eggs()`, `world.targets(group)`. Sempre registrati da `createStoryRegistry`; `stepTypes` aggiunge tipi nuovi.
- **Contenuti** (`CONTENT_VERSION` 0.2.0): le 9 missioni giocabili hanno `steps` = gli stessi passi storici (stessi id, `legacySteps` conservato); solo il primo passo è checkpoint (`checkpoint: false` sugli altri); la ricompensa porta `label` (motivo dei PE, come prima). Le altre 87 restano senza passi. Nessun nuovo tipo di missione, nessun contenuto nuovo.
- **Fonte di verità unica**: `story.completed` / `story.active`. `game.completed` / `game.active` sono uno **specchio** scritto solo da `save/authority.js` e da `storyhost.js` a ogni adozione: una versione precedente dell'app legge ancora il salvataggio; `game.completed` non perde mai voci.
- **Migrazione all'avvio** (`adoptStoryAuthority`, pura, idempotente, nessun dato tolto): unione delle completate (sync), importazione di `game.active` dal primo passo quando non coincide con lo specchio di `story.active` (salvataggio F1.2–F1.4 o scritto da una versione precedente), riparazione, ripresa dal checkpoint, specchio. Flag, variabili, ledger, dialoghi visti e run restano invariati (anche con zero completate).
- **Riavvio** = ripresa dal checkpoint: per le missioni storiche dal primo passo, come prima. **Morte** (`beginStep` → `playerDown`) e **tempo scaduto**: politica `retryStep`, il passo corrente ricomincia.
- **Completamento**: ricompensa, completata e avvio della successiva principale giocabile in **un solo commit** (`chain` del director), come il motore storico che salvava una volta sola. Avvisi nello stesso ordine di prima ("Completata" con gli importi effettivi tramite `onReward`, prima del passaggio di livello; poi "Missione: …"). Uova e torri: completate anche senza tracciamento e prima dello sblocco (`completeGlobal`), come prima; se la scrittura fallisce il completamento si ritenta (controllo a ogni aggiornamento). Avviare la missione già attiva la fa ripartire dal primo passo in un solo commit (`start(id, { restart: true })`). **`complete(q)` diretto** (contratto storico, ampio): qualsiasi missione registrata e non completata, attiva o no, anche bloccata o senza passi (`completeMission` del director, un solo commit, ricompensa una volta sola grazie a `completed` + ledger); se era la tracciata, o non ce n'era una, parte la successiva come prima, altrimenti la tracciata resta com'è. Missione già completata o scrittura non riuscita → `false`, nessun effetto.
- **Senza archivio (memoria) o in sola lettura**: nessuna scrittura è possibile, lo stato si adotta in memoria (il gioco prosegue come prima, con l'avviso). **Errore di scrittura temporaneo** (spazio, scrittura, slot bloccato): il commit non viene adottato e si riprova al massimo una volta al secondo (`retryMs`, anche durante una verifica in sospeso); vedi DT-16.
- **Effetti dei dialoghi**: non abilitati (il runner li rifiuta ancora). Le guardie di `ground.js` / `flight.js` non sono collegate: vedi DT-17.

## Missione tecnica di prova e passo "Parla" (F1.6) — `game/src/devlab/`
Solo con l'interruttore di sviluppo (`?dev=chars`, mai nell'APK). **Fuori dal manifest**: registro del gioco, `CONTENT_VERSION` (0.2.0), le 9 missioni, l'API di `questsys` e i salvataggi normali non cambiano.
- **Passo `talk` (Parla)** in `story/steps/talk.js`, registrato **solo** dal laboratorio (non è tra i 5 tipi storici). Avanza soltanto quando il dialogo indicato, con il personaggio indicato, si **conclude normalmente** (ultima battuta o scelta finale, chiusura `finito`) ed è stato **aperto dopo l'ingresso nel passo**. Non contano: ✕/Esc, Indietro, focus perso, app in background, chiusure del gestore (pausa, menu, volo, distanza), errore, altro personaggio, altro dialogo, conversazione iniziata prima del passo o prima di una morte. La morte ripete il passo (`retryStep`); alla ripresa conta solo una conversazione nuova.
- **Registro delle conversazioni** (`devlab/talklog.js`): unico aggancio ai dialoghi, di sola lettura (`DialogueSession` notifica `onOpen` / `onClose` con id del dialogo e motivo). **Effetti dei dialoghi sempre disabilitati**: il runner li rifiuta ancora; il dialogo usato è il pilota di Gunnar (F1.4), senza effetti.
- **Missione** `lab.f16` (`devlab/content.js`, testi provvisori): `reach` fucina → `talk` con Gunnar (`pilot.gunnar.fucina`) → `reach` Sala Grande. Ogni passo è un checkpoint. Ricompensa di prova (`grant`, +25 monete **del laboratorio**) una sola volta grazie al ledger.
- **Isolamento** (`devlab/lab.js`): registro proprio (`createLabRegistry`), `SaveManager` proprio su un archivio con prefisso `vaelmar-lab-f1.6/` (`devlab/storage.js`), stato di gioco proprio; stesso motore della partita (Director, `storyhost`, transazioni, riparazione all'avvio). Nessuna scrittura, ricompensa o flag nello stato o nei salvataggi normali; la v1 normale non viene migrata nel laboratorio. Archivio di prova danneggiato → si prosegue in memoria senza toccare nulla. Avvisi marcati `[prova]`; nessun cambio all'interfaccia del gioco.
- **Agganci nel gioco** (`main.js`, solo dentro l'interruttore): creazione del laboratorio, avvio della missione alla partenza, aggiornamento con la posizione del giocatore (a piedi o in volo), morte inoltrata. `questsys.js` esporta `MarkerView` (stessi segnalini, istanza separata).
- Fuori perimetro: Atto I, storia, volo, DT-17, altri tipi di passo, contenuti definitivi; prova su telefono reale (F1.7).

## Debito tecnico
- **DT-1 — Validatore e condizioni `not`.** Il controllo delle missioni irraggiungibili considera ogni `{ not: … }` sempre soddisfacibile. Una missione bloccata solo da un `not` impossibile (per esempio `not` di un flag impostato all'avvio e mai spento) non viene segnalata. **Da risolvere prima della validazione definitiva della campagna** (analisi dei flag che possono restare spenti o essere spenti con `clearFlag`).
- **DT-2 — Test Android reali mancanti.** Chiusura forzata, sospensione e riapertura sono verificate solo in simulazione e nel browser. Nessuna garanzia sulla perdita massima di dati finché non si prova su telefono (F1.7).
- **DT-3 — Limite delle quarantene.** Con 3 salvataggi danneggiati già conservati, un quarto slot danneggiato blocca il salvataggio finché il giocatore non le elimina da Opzioni. Raro, ma da rivedere con dati reali.
- **DT-4 — Versione dell'app. RISOLTO (C3).** `APP_VERSION` viene da `VERSION_NAME` di `android/build.sh` (esbuild `--define:__APP_VERSION__`); senza build vale `dev`.
- **DT-5 — Script di test nel browser. RISOLTO (C2).** In `tests/browser/`, comandi in `docs/TEST.md`.
- **DT-6 — Notifiche durante l'adozione di transazioni riconciliate. RISOLTO (F1.5).** `Director.adopt()` ricava gli eventi dalla differenza tra lo stato precedente e quello adottato (`stepDone`, `missionComplete`, `missionAbandon`, `missionStart`, con `adopted: true`); uno stato adottato durante un autosalvataggio viene consegnato subito al director (`onAdopt`). Test: `tests/story/director.test.mjs`, `tests/quests/questcore.test.mjs`.
- **DT-7 — Prova di "non persistita". VERIFICATO (F1.5), nessuna modifica.** Con letture incoerenti (scrittura avvenuta, slot letto vuoto) la conclusione "non persistita" può essere sbagliata, ma non produce ricompense doppie: la memoria non adotta nulla, ogni documento su disco è una copia completa con la ricompensa al massimo una volta, la nuova scrittura va nello stesso slot; al riavvio si carica uno dei documenti, mai una somma. Resta possibile perdere progressi **non confermati** (come per ogni crash). Test: `tests/quests/questcore.test.mjs` (DT-7).
- **DT-8 — Animazioni e aspetto provvisori (F1.3).** I modelli hanno solo `idle` e `walk`: il lavoro è simulato con piccole variazioni procedurali (inclinazione e rotazione del busto). I quattro personaggi usano gli stessi modelli degli abitanti anonimi e si distinguono solo per l'etichetta di prova. Da sostituire con asset definitivi (previa autorizzazione dei crediti).
- **DT-9 — Ostacoli circolari (F1.3).** Navigazione e collisioni usano i cerchi degli edifici già esistenti (come Arin e gli abitanti anonimi): gli angoli degli edifici rettangolari possono essere sfiorati visivamente. La deviazione attorno agli ostacoli è semplice (profondità 3); in un villaggio più fitto servirà una griglia o un grafo di percorsi.
- **DT-10 — Abitanti anonimi e personaggi non si evitano a vicenda (F1.3).** Per lasciare invariato il comportamento degli anonimi (`npcs.js` non modificato) le due popolazioni possono compenetrarsi tra loro.
- **DT-11 — Prestazioni solo nel browser (F1.3).** Le misure comparative sono fatte con Chromium headless e grafica software; nessun dato su telefono reale fino a F1.7.
- **DT-12 — Comparsa di riserva visibile (F1.3).** Se un personaggio viene inquadrato da vicino prima di essere apparso, dopo 3 s compare di colpo. Raro (caricamento o salto vicino a lui); da sostituire con una dissolvenza quando i materiali saranno per copia.
- **DT-13 — Dialoghi: prova su telefono mancante (F1.4).** Tasto Indietro reale, latenza del tocco, leggibilità del pannello e margini dello schermo sono verificati solo nel browser (Indietro simulato chiamando `onBack`). Da provare in F1.7.
- **DT-14 — Esc con il mouse bloccato (F1.4).** Su computer, con il puntatore bloccato, il primo Esc può essere consumato dal browser per sbloccarlo; potrebbe servire un secondo Esc per chiudere il dialogo (✕ ed E/Invio funzionano). Da verificare a mano su Chrome e Firefox.
- **DT-15 — Blocco del movimento dopo una chiusura in volo (F1.4).** Il controllo "comandi rilasciati" gira solo a piedi: se il dialogo si chiude perché si sale sul drago, resta armato fino al ritorno a terra (blocca solo se i tasti sono ancora tenuti). Effetto trascurabile.
- **DT-16 — Errori di scrittura temporanei (F1.5).** Con uno spazio pieno o uno slot bloccato il completamento di un passo o di una missione aspetta una scrittura riuscita (contratto di F1.2: niente adozione senza salvataggio); il motore storico invece completava in memoria. Anche avvio e abbandono dal diario non hanno effetto finché la scrittura non riesce (resta l'avviso "Salvataggio non riuscito"). Senza archivio o in sola lettura il gioco prosegue come prima. Da rivedere con dati reali (F1.7).
- **DT-17 — Guardie di Brace e del volo (F1.5).** Il piano F1.1 prevede un controllo all'ingresso in `ground.js` / `flight.js` basato su `capabilities.js`. Con i contenuti attuali nessuna missione assegna i flag di Brace: una partita nuova non potrebbe volare e m1.1 diventerebbe impossibile. Per la parità le guardie **non** sono collegate; vanno collegate insieme ai contenuti che assegnano i flag (Atto I).

