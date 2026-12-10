---
name: vaelmar-salvataggi
description: "Salvataggi di Vaelmar: SaveManager v2, migrazione v1, posizione, punto sicuro, compatibilità. Usala per ogni modifica che tocca stato o salvataggi."
---

Prima leggi `.claude/VAELMAR_REGOLE.md`. Etichetta il lavoro con [F] fatto, [I] ipotesi, [P] proposta.

## Fatti
- `game/src/save/`: GAME_SCHEMA = 2 e GAME_MIGRATIONS = [].
- `checkGame` controlla solo i campi noti; `pos` può essere null o un array di 3 numeri.
- `main.js:216` `savePos`: a piedi salva `petPos + 30`, cioè la posizione di Brace. Va corretto (P7).
- Il salvataggio automatico parte ogni 5 s e alla pausa dell'app.

## Progetto
- Posizioni di Arin e di Brace separate, con campo opzionale.
- Punto sicuro al caricamento: acqua, sotto il terreno o fuori dai confini → punto valido più vicino.
- Le fixture si trovano in `tests/save/helpers.mjs`.
