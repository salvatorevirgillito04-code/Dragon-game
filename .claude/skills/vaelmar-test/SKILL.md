---
name: vaelmar-test
description: "Test di Vaelmar: quali comandi eseguire, come leggerli, gruppi A/B della mappa, test nel browser. Usala per eseguire o pianificare test."
---

Prima leggi `.claude/VAELMAR_REGOLE.md`. Etichetta il lavoro con [F] fatto, [I] ipotesi, [P] proposta.

## Comandi
- `npm test`: unitari (159/159 al 91c7bf7).
- `node --test 'tests/map/*.test.mjs'`: 10/10 il 9/12/2026, con A1–A4 = istantanea della mappa attuale e B1–B6 = vincoli permanenti. Non usare la forma con la sola directory, fallisce.
- `node tests/map/runtime.cjs`, `npm run test:lab`, `test:saves`, `test:quests`, `test:apk` (Playwright con Chromium preinstallato).
- `npm run test:chars-perf`: lungo, oltre 30 minuti; solo con un motivo.

## Regole
- Riporta comando, numero di test superati e falliti, ed eventuale instabilità.
- Dopo la modifica della mappa possono fallire solo A1–A4, con ogni differenza documentata.
