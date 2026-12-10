---
name: vaelmar-materiali
description: "Materiali e texture di Vaelmar: biomi, texture CC0 (Poly Haven, ambientCG), coerenza visiva. Usala per scegliere o importare texture."
---

Prima leggi `.claude/VAELMAR_REGOLE.md`. Etichetta il lavoro con [F] fatto, [I] ipotesi, [P] proposta.

## Strumento verificato
- `node .claude/tools/assets.mjs polyhaven search textures <parola>`
- `node .claude/tools/assets.mjs ambientcg search <parola>`
- `node .claude/tools/assets.mjs download <url> <cartella> --source ... --id ...`: scrive anche LICENZE-ASSET.json.

## Regole
- Scarica solo in una cartella temporanea o in una cartella approvata.
- Nel gioco nessun asset senza approvazione dell'utente.
- Texture attuali: `game/assets/t_*.jpg` e `trees.webp`.
- Kenney: il sito rifiuta le richieste automatiche; si scarica a mano dall'utente (CC0).
