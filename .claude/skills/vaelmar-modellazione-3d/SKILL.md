---
name: vaelmar-modellazione-3d
description: "Modellazione 3D per Vaelmar: GLB, budget Android, validazione Khronos, uso di Blender quando disponibile. Usala per creare, importare o controllare modelli."
---

Prima leggi `.claude/VAELMAR_REGOLE.md`. Etichetta il lavoro con [F] fatto, [I] ipotesi, [P] proposta.

## Strumenti verificati
- `node .claude/tools/gltf-validate.mjs <file|cartella>`: Khronos glTF Validator 2.0.0-dev.3.10, installato in `.claude/tools`.
- Il 9/12/2026: 27/27 GLB del gioco senza errori. Avvisi: tangenti generate a runtime (27) e mesh con skin non alla radice (10).

## Budget attuale [F]
- Edifici 17–23 mila triangoli; personaggi circa 9,5–16 mila; drago circa 19,8 mila.

## Blender
- Blender MCP (PyPI `blender-mcp` 2.0.0, repository ahujasid/mcp-for-blender) richiede Blender aperto con l'add-on, quindi solo sul PC dell'utente.
- Nel container Blender non c'è.
