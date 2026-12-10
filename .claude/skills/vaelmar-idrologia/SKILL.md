---
name: vaelmar-idrologia
description: "Idrologia di Vaelmar: fiumi, laghi in quota, guadi attraversabili, cascate, waterLevelAt. Usala per progettare o verificare l'acqua."
---

Prima leggi `.claude/VAELMAR_REGOLE.md`. Etichetta il lavoro con [F] fatto, [I] ipotesi, [P] proposta.

## Fatti
- `WORLD.water = 0` è un valore unico, usato da `ground.js`, `flight.js`, `layout.js` (`g()`) e `world.js`.
- I riflessi del profilo alto usano un solo Reflector a quota 0 (`world.js:161`).
- Il fiume attuale è `riverX(z)` in `terrain.js`; ha un solo guado geometrico, nei Picchi.

## Progetto (P3)
- `hydro.js`: fiumi come linee con quota per nodo, sempre in discesa; laghi come poligoni con livello; guadi dichiarati, profondi al massimo circa 0,6 m.
- `waterLevelAt(x,z)` sostituisce `WORLD.water`. Il mare resta a 0.
- Fiumi e laghi in quota avranno riflessi simulati.

## Accettazione
- Ogni guado va attraversato dalla regola reale di Arin e dalla navigazione dei personaggi.
