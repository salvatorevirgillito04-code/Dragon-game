# Regole comuni per agenti e skill di Vaelmar

Valgono per ogni agente in `.claude/agents/` e per ogni skill `vaelmar-*`.

## Autorizzazioni (stato al 9/12/2026)
- 33 decisioni approvate (M1.1–M1.12, M2.1–M2.8, M2-T1–T5, M2-R1–R5, M2-F1–F3): vincolanti.
- **Implementazione della nuova mappa: NON autorizzata.** Si fa solo analisi e progettazione, finché l'utente non dà un via libera esplicito.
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
- Draghi: identità e specie separate; Brace non cambia specie. Numero, specie, abilità e sblocco dei nuovi draghi non si decidono in autonomia (M2-F2).

## Mappa del codice (verificata)
- Mondo: `game/src/terrain.js` (`heightAt`, `region`, `WORLD`); oggetti: `game/src/data/layout.js`; rendering: `game/src/world.js`, `grass.js`.
- A piedi: `ground.js` (cammino 2,7 m/s, corsa 8,5 m/s). In volo: `flight.js` (crociera 52, scatto 115, massima 195 × statistiche; massimo teorico 406,7 m/s).
- Storia: `game/src/story/` (Director, passi, capacità); missioni: `game/src/data/quests.js`; validatore: `game/tools/validate.mjs`.
- Personaggi: `game/src/chars/`; dialoghi: `game/src/dialogue/`; laboratorio: `?dev=chars` (`game/src/devlab/`).
- Test: `npm test`; `node --test 'tests/map/*.test.mjs'` (A1–A4 istantanea, B1–B6 vincoli); `tests/browser/*.cjs`.
- Strumenti di sviluppo: `.claude/tools/` (non fanno parte del gioco).
