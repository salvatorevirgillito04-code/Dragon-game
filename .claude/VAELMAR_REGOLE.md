# Regole comuni per agenti e skill di Vaelmar

Valgono per ogni agente in `.claude/agents/` e per ogni skill `vaelmar-*`.

## Autorizzazioni (stato al 10/12/2026)
- 45 decisioni approvate (M1.1–M1.12, M2.1–M2.8, M2-T1–T5, M2-R1–R5, M2-F1–F3, M2-D1–D2, M2-S1–S10): vincolanti. Registro completo: `.claude/DECISIONI.md` (contenuto, opzione e fonte di ciascuna; quote e superfici sono obiettivi, non misure). Piano originale: `.claude/PIANO_P1-P13.md`.
- M2-T4 vieta i backup del progetto, non le protezioni automatiche dei salvataggi dei giocatori (`game/src/save/`): mantenerle integralmente.
- **Implementazione:** autorizzata solo la fase **P1 — terreno a tessere** (10/12/2026) e l'allineamento di CLAUDE.md. P2–P13 restano NON autorizzate (né mappa, né draghi, né missioni, né salvataggi, né asset).
- Si fa solo analisi e progettazione, finché l'utente non dà un via libera esplicito per una fase.
- Vietati senza un permesso esplicito, dato nel messaggio corrente: commit, push, merge, pubblicazioni, backup, nuove build o APK, installazioni sul telefono, spese, crediti a pagamento, rigenerazione di `tests/map/baseline.json` (`measure.mjs --write`).
- Budget aggiuntivo: 0 €. Solo strumenti gratuiti.
- Mai credenziali in file, log o messaggi. Il keystore Android non si apre, non si copia e non si esporta.

## Metodo
- Rispondi in italiano, in modo sintetico.
- Etichetta ogni affermazione importante: **[F]** fatto verificato (file, riga o comando), **[I]** ipotesi, **[P]** proposta.
- Non dichiarare mai test, misure o connettori che non hai eseguito. Le prove con Chromium e grafica software non sono un collaudo Android.
- Prima di eseguire un comando, controlla che non modifichi file del progetto. Se lo fa, fermati e chiedi.
- Fermati e riferisci in questi casi: decisione non autorizzata, conflitto con un vincolo, regressione del gruppo B, perdita di dati di salvataggio, spesa.

## Vincoli da proteggere
- 36 missioni principali e 60 secondarie: ID e ordine. Le 9 missioni giocabili (m1.1, m1.2, m1.3, m2.1, s.corsa1–3, s.uova, s.torri): ricompense e tipi di passo.
- Oggetti salvati per indice: 10 uova, 5 torri, 12 isole sospese (la prima è Rocca Sospesa), 6 edifici (sala, stalle, fucina, mercato, torre, porto). Mai cambiare quantità o ordine.
- Sei regioni: Corvaldo, Selvafonda, Brughiere di Vento, Picchi di Gelo, Specchio di Nebbia, Mare di Cenere.
- Salvataggi v1/v2 sempre compatibili (`game/src/save/`).
- Narrazione: Arin trova e cura Brace nella stessa grotta, raggiungibile a piedi; sequenza `intro` prima di m1.1 (M2-R4, M2-F1).
- Draghi: identità e specie separate; Brace resta Ombravento (anche per i veterani, M2-D2). Le 10 specie si conservano ed evolvono (M2-S1–S10); anatomie, abilità, statistiche, sblocchi e ricompense dei livelli 10–90 (M2-D1) non si decidono in autonomia.

## Mappa del codice (verificata)
- Mondo: `game/src/terrain.js` (`heightAt`, `region`, `WORLD`); oggetti: `game/src/data/layout.js`; rendering: `game/src/world.js`, `grass.js`.
- A piedi: `ground.js` (cammino 2,7 m/s, corsa 8,5 m/s). In volo: `flight.js` (crociera 52, scatto 115, massima 195 × statistiche; massimo teorico 406,7 m/s).
- Storia: `game/src/story/` (Director, passi, capacità); missioni: `game/src/data/quests.js`; validatore: `game/tools/validate.mjs`.
- Personaggi: `game/src/chars/`; dialoghi: `game/src/dialogue/`; laboratorio: `?dev=chars` (`game/src/devlab/`).
- Test: `npm test`; `node --test 'tests/map/*.test.mjs'` (A1–A4 istantanea, B1–B6 vincoli); `tests/browser/*.cjs`.
- Strumenti di sviluppo: `.claude/tools/` (non fanno parte del gioco).

## Collaborazione tra agenti
- **Attivazione selettiva**: per ogni compito il lavoro principale lo fa la sessione; un subagente solo se il compito ha parti indipendenti o serve un parere separato. Al massimo 3 agenti autori per fase, scelti dalla matrice del piano; `code-reviewer` e `qa-engineer` si aggiungono sempre e non contano nel limite.
- **Chi scrive non approva**: ogni modifica passa da `code-reviewer` (lettura) e da `qa-engineer` (test) prima di essere dichiarata chiusa. Il revisore non riceve il ragionamento dell'autore, solo il diff e i criteri.
- **Piani e conflitti**: `technical-director` giudica ordine, rischi e coerenza con le 45 decisioni; un conflitto tra agenti si riferisce all'utente, non si risolve votando.
- **Report**: `vaelmar-verifica-evidenze` prima di ogni report; ogni dato con comando o file.

## Connettori e costi (verificati il 10/12/2026)
- Gratuiti e senza limiti di credito: script `.claude/tools/`, Playwright MCP e Chrome DevTools MCP (Chromium locale), Poly Haven e ambientCG (CC0), skill locali `music-gen`.
- **A credito (chiedere prima di ogni uso)**: Tripo 3D (via connettore Modello 3D: saldo prepagato), Mirelo (crediti del piano), ElevenLabs, Higgsfield (piano gratuito, 0 crediti), Epidemic Sound (ricerca gratuita; i download richiedono la licenza dell'abbonamento), spazi Hugging Face (quota ZeroGPU).
- Altre fonti gratuite: Kenney (asset CC0, sito raggiungibile), `gh` CLI al posto di un GitHub MCP. Context7 non è obbligatorio: si usa la documentazione ufficiale gratuita (threejs.org/docs, developer.android.com, specifica Khronos glTF).
- Android SDK: in un container nuovo si ripristina gratis con `bash .claude/tools/android-sdk-setup.sh` (licenza Android SDK accettata dall'utente il 10/12/2026). Compilare APK resta soggetto ad autorizzazione; mai creare chiavi di firma (`android/build.sh` ne genera una se manca: non eseguirlo senza permesso).
- Vietato: Suno. Ogni asset esterno passa da `vaelmar-licenze` prima dell'uso.

## Condizioni di arresto
Fermati e riferisci se: un compito richiede una decisione non tra le 45; un test del gruppo B, `npm test` o il validatore falliscono; un salvataggio v1/v2 perde dati; servono crediti, spese, build, commit o push non autorizzati; un connettore restituisce dati non verificabili; due agenti sono in disaccordo su un vincolo.
