---
name: vaelmar-memoria-progettuale
description: "Memoria progettuale di Vaelmar: dove stanno decisioni, stato e storia del progetto, e come aggiornarli senza duplicare. Usala a inizio compito o quando serve contesto passato."
---

Prima leggi `.claude/VAELMAR_REGOLE.md`. Etichetta il lavoro con [F] fatto, [I] ipotesi, [P] proposta.

## Fonti, in ordine
1. Il messaggio corrente dell'utente.
2. `.claude/VAELMAR_REGOLE.md`.
3. `docs/ARCHITETTURA_NARRATIVA.md` e `docs/TEST.md`.
4. `tests/map/README.md` e `baseline.json`.
5. `git log`, che va solo letto.

## Regole
- Lo stato del repository si verifica sempre leggendolo (HEAD, file), non si ricorda.
- Le note personali dell'utente (memoria cloud) non sono il posto per fatti del repository.
- Per un riepilogo dello stato: `node .claude/tools/evidence.mjs`.
