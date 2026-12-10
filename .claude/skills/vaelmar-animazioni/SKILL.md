---
name: vaelmar-animazioni
description: "Animazioni di Vaelmar: AnimationMixer, fusione cammina/corsa/fermo, ali in volo, NPC. Usala per animazioni nuove o correzioni."
---

Prima leggi `.claude/VAELMAR_REGOLE.md`. Etichetta il lavoro con [F] fatto, [I] ipotesi, [P] proposta.

## Fatti
- In `ground.js` la fusione idle/walk/run è pesata e il timeScale della corsa è limitato a 0,6–1,5.
- In `flight.js` i parametri flap e dive guidano le ali.
- NPC: `game/src/chars/` (brain, activities).

## Regole
- Le animazioni non devono cambiare la fisica.
- Verifica a occhio con uno screenshot o uno screencast (Chrome DevTools MCP).
