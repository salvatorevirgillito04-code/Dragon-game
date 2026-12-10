---
name: vaelmar-fisica
description: "Fisica di Vaelmar: volo (velocità, stamina, collisioni, confini), camminata, collisioni con isole ed edifici, passo temporale. Usala per meccaniche di movimento."
---

Prima leggi `.claude/VAELMAR_REGOLE.md`. Etichetta il lavoro con [F] fatto, [I] ipotesi, [P] proposta.

## Fatti
- `flight.js`: crociera 52, scatto 115, massima 195, tutte × stats.speed; tetto a 1.700 m; confine circolare a 4.600 m con rientro a 1,2 rad/s.
- `main.js:317`: passo temporale massimo 0,05 s.
- Velocità massima teorica 406,7 m/s, cioè 20,3 m per passo.
- `ground.js`: cammino 2,7 m/s, corsa 8,5 m/s; collisori circolari.

## Regole
- Le protezioni (confini, collisioni) devono funzionare a qualunque velocità: blocco della posizione dopo il movimento.
- Ogni modifica va provata con una simulazione a 406,7 m/s in tutte le direzioni.
