---
name: vaelmar-narrativa
description: "Narrativa di Vaelmar: brief 'Il patto delle ali', 12 atti, sequenze narrative (intro), flag, capacità, dialoghi. Usala per contenuti o verifiche di storia."
---

Prima leggi `.claude/VAELMAR_REGOLE.md`. Etichetta il lavoro con [F] fatto, [I] ipotesi, [P] proposta.

## Fonti
- Fonte di verità: il brief, l'approvazione F0, le decisioni F1.1 A/B e M2-R4/M2-F1, e `story/content/acts.js` (12 atti).
- GDD e TABELLE sono design precedente.

## Fatti
- Il Director (`story/core/director.js`) esegue passi solo dentro missioni con un ID.
- Le capacità (`core/capabilities.js`) sono calcolate, ma il gameplay non le legge ancora.
- Flag: `brace.met`, `brace.bonded`, `cap.flight.scripted`, `cap.flight.free`, `legacy.veteran`.

## Vincoli
- Sequenza `intro` (approvata): Arin parte a piedi da Corvaldo, trova Brace ferito nella grotta, lo cura lì e nasce il legame; poi si sblocca m1.1.
- Niente nuovi ID di missione; salvataggi a ogni checkpoint.
