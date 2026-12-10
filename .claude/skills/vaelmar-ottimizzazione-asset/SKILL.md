---
name: vaelmar-ottimizzazione-asset
description: "Ottimizzazione asset per Android: triangoli, texture, compressione, LOD, peso dell'APK. Usala prima di aggiungere o sostituire asset."
---

Prima leggi `.claude/VAELMAR_REGOLE.md`. Etichetta il lavoro con [F] fatto, [I] ipotesi, [P] proposta.

## Passi
1. Valida con `.claude/tools/gltf-validate.mjs` e annota triangoli, texture e MB.
2. Confronta con il budget del ruolo, ricavato dai modelli esistenti (vedi vaelmar-modellazione-3d).
3. Per gli oggetti ripetuti preferisci InstancedMesh (`world.js` lo usa già per alberi e rocce).
4. Texture 1K o 2K JPG/WebP; niente 4K su Android senza misura.
5. Ogni ottimizzazione va misurata: prima e dopo (MB, draw call, FPS). Senza misura è [I].
