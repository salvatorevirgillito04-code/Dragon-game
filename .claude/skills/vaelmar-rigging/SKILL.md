---
name: vaelmar-rigging
description: "Rigging per Vaelmar: scheletri glTF, skin, bind, avvisi NODE_SKINNED_MESH_NON_ROOT. Usala per rig di Arin, Brace, NPC e futuri draghi."
---

Prima leggi `.claude/VAELMAR_REGOLE.md`. Etichetta il lavoro con [F] fatto, [I] ipotesi, [P] proposta.

## Fatti
- Modelli rigged: rider_walk(_hd) con 3 clip, dragon_walk(_hd) con 1 clip, npc_* con 2 clip.
- Hanno tutti l'avviso NODE_SKINNED_MESH_NON_ROOT: non è un errore, ma conviene correggerlo nei nuovi rig.

## Regole
- I nuovi draghi riusano un rig compatibile, così le animazioni si condividono.
- Controllo con il validatore e un'anteprima nel browser (Playwright MCP).
