---
name: vaelmar-terreno
description: "Terreno di Vaelmar: heightAt, region, mesh, tessere e LOD, quote e pendenze. Usala per lavorare o misurare il terreno."
---

Prima leggi `.claude/VAELMAR_REGOLE.md`. Etichetta il lavoro con [F] fatto, [I] ipotesi, [P] proposta.

## Fatti
- `game/src/terrain.js`: `heightAt` analitico (rumore fbm e ridged più forme); `region()` a regole radiali.
- `world.js:69`: una sola PlaneGeometry con 220 o 360 suddivisioni, cioè un vertice ogni 36 o 22 m.
- La fisica usa la formula a qualunque risoluzione; il disegno usa la mesh. I dettagli sotto i 100 m appaiono male.

## Progetto (P1)
- Tessere da 500 m (16×16) con 3 LOD e bordi abbassati.
- Prima riorganizzazione a `heightAt` invariata: A1–A4 devono restare verdi.

## Controlli
- Regola di camminata di Arin: `h1 > water+0.4` e pendenza < 1,6.
- Navigazione dei personaggi: pendenza massima 0,9, altezza minima 4 m.
