---
name: vaelmar-npc
description: "NPC di Vaelmar: registro, cervello, attività, navigazione, livelli di dettaglio e sospensione. Usala per personaggi e aree di navigazione."
---

Prima leggi `.claude/VAELMAR_REGOLE.md`. Etichetta il lavoro con [F] fatto, [I] ipotesi, [P] proposta.

## Fatti
- `chars/manager.js` LIMITS: show 260, anim 140, shadow 90, suspend 600, area 420.
- Un'unica area di navigazione, centrata sul villaggio (`createNav`).
- Laboratorio: `?dev=chars`. Test: `tests/chars` e `tests/browser/chars.cjs`.

## Progetto
- Più aree di navigazione: villaggio, sentiero, grotta.
- Il costo di ogni area va misurato prima di adottarla.
