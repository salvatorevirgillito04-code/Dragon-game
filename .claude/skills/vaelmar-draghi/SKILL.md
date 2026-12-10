---
name: vaelmar-draghi
description: "Draghi di Vaelmar: Brace, catalogo delle 10 specie, statistiche, potenziamenti, architettura per più draghi. Usala per qualunque lavoro sui draghi."
---

Prima leggi `.claude/VAELMAR_REGOLE.md`. Etichetta il lavoro con [F] fatto, [I] ipotesi, [P] proposta.

## Fatti
- `data/progression.js:23-33`: 10 specie (ombravento 1, scagliamare 10, rocciafiamma 20, brinala 30, fulgorante 40, vesprolume 50, cardosilva 60, sabbiarco 70, nebulastro 80, ytharide 90), sbloccate dal livello del giocatore tramite uova (`rewardFor`).
- Effetto in gioco di una specie: solo la tinta del modello (`dragon.js:167`). Le capacità descritte non sono implementate.
- Statistiche: `dragonStats(level)` per il drago di livello 1–50, più i potenziamenti ali, polmoni e fiamma (massimo 20 ciascuno, `state.js`).
- Velocità massima teorica: 406,7 m/s.
- Abilità che funzionano: Doppio Soffio e Fiamma Blu; le altre sono solo etichette.

## Vincoli (M2-F2)
- Identità e specie separate; Brace non cambia specie.
- I nuovi draghi arrivano tramite missioni.
- Non decidere numero, specie, abilità, cavalcabilità o modo di sblocco.

## Decisioni aperte
- Cosa diventano le uova date ai livelli 10–90.
- Cosa diventa il drago dei veterani con un'altra specie (fixture `V1_VET`).
