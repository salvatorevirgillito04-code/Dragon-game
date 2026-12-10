---
name: vaelmar-missioni
description: "Missioni di Vaelmar: 36 principali e 60 secondarie, 9 giocabili, passi, ricompense, validatore. Usala per creare o verificare missioni senza rompere ID e ordine."
---

Prima leggi `.claude/VAELMAR_REGOLE.md`. Etichetta il lavoro con [F] fatto, [I] ipotesi, [P] proposta.

## Fatti
- Dati: `game/src/data/quests.js` e `story/content/missions/legacy.js`.
- Tipi di passo: reach, rings, collect, altitude, destroy, talk.
- Giocabili (dalla baseline):
  - m1.1 `rings:8`;
  - m1.2 reach, rings:10, collect:5;
  - m1.3 reach, altitude;
  - m2.1 `destroy:galleon`;
  - s.corsa1–3;
  - s.uova `collect:eggs`;
  - s.torri `destroy:towers`.
- Validatore: `node game/tools/validate.mjs`. Test del vincolo: B1 e B2 in `tests/map/map.test.mjs`.

## Regole
- Mai cambiare ID, ordine, ricompense o tipi di passo delle missioni giocabili.
- Le nuove coordinate di una missione vanno nella tabella di corrispondenza (M2-T1).
