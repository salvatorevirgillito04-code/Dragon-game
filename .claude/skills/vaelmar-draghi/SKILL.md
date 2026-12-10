---
name: vaelmar-draghi
description: "Draghi di Vaelmar: Brace, catalogo delle 10 specie, statistiche, potenziamenti, architettura per più draghi. Usala per qualunque lavoro sui draghi."
---

Prima leggi `.claude/VAELMAR_REGOLE.md`. Etichetta il lavoro con [F] fatto, [I] ipotesi, [P] proposta.

## Fatti
- `game/src/data/progression.js:23-33`: 10 specie (ombravento 1, scagliamare 10, rocciafiamma 20, brinala 30, fulgorante 40, vesprolume 50, cardosilva 60, sabbiarco 70, nebulastro 80, ytharide 90), sbloccate dal livello del giocatore tramite uova (`rewardFor`).
- Effetto in gioco di una specie: solo la tinta del modello (`dragon.js:167`). Le capacità descritte non sono implementate.
- Statistiche: `dragonStats(level)` per il drago di livello 1–50, più i potenziamenti ali, polmoni e fiamma (massimo 20 ciascuno, `state.js:98`).
- Velocità massima teorica: 406,7 m/s.
- Abilità che funzionano: Doppio Soffio e Fiamma Blu; le altre sono solo etichette.

## Vincoli (M2-F2)
- Identità e specie separate; Brace non cambia specie.
- I nuovi draghi arrivano tramite missioni principali e secondarie.
- Non decidere numero, specie, abilità, cavalcabilità o modo di sblocco.

## Decisioni approvate (10/12/2026)
- **M2-D1 C**: le uova dei livelli 10–90 (`rewardFor`) diventano ricompense miste (risorse, equipaggiamento, abilità, potenziamenti). Le singole ricompense **non sono definite**: non inventarle.
- **M2-D2 C**: migrazione conservativa dei veterani (fixture `V1_VET`). Brace torna Ombravento con livello, XP e potenziamenti invariati; gli sblocchi storici (`dragon.unlocked`) si registrano a parte, senza assegnare altri draghi.
- **M2-S1–S10 C**: si conservano ed evolvono selettivamente le 10 specie (Ombravento, Scagliamare, Rocciafiamma, Brinala, Fulgorante, Vesprolume, Cardosilva, Sabbiarco, Nebulastro, Ytharide), con modelli, anatomie, animazioni e abilità coerenti e distinti.

## Due livelli di lavoro
- **Architettura multidrago** (implementabile solo con via libera): registro dei draghi posseduti, identità (nome, legame) separata dalla specie, stato per drago, sblocchi storici, migrazione v2.
- **Contenuti** (da approvare specie per specie): anatomia, modello, animazioni, abilità, statistiche, missione di sblocco. Agente: `dragon-designer`.
