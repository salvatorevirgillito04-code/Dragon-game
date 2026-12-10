---
name: vaelmar-shader
description: "Shader di Vaelmar: terreno con texture per vertice, acqua, cielo, nubi, nebbia, costo per frame su mobile. Usala per scrivere o modificare shader."
---

Prima leggi `.claude/VAELMAR_REGOLE.md`. Etichetta il lavoro con [F] fatto, [I] ipotesi, [P] proposta.

## Fatti
- Shader personalizzati in `world.js`: cielo, acqua (fresnel e nebbia), nubi istanziate.
- Il terreno usa colori e pesi sabbia/ghiaia/neve per vertice.
- Nebbia FogExp2 0,00023.

## Regole
- Niente cicli o texture in più nel fragment shader senza misura su Android.
- Le tessere devono riprodurre gli stessi attributi per vertice.
- Verifica: screenshot prima/dopo e traccia delle prestazioni (Chrome DevTools MCP); su telefono solo con il protocollo Android.
