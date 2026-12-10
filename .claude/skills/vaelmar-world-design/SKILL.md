---
name: vaelmar-world-design
description: "World design di Vaelmar: regioni, superfici obiettivo, percorsi, insediamenti, grotta di Brace, confini. Usala per progettare o valutare la geografia della mappa."
---

Prima leggi `.claude/VAELMAR_REGOLE.md`. Etichetta il lavoro con [F] fatto, [I] ipotesi, [P] proposta.

## Obiettivi approvati
- 8×8 km (64 km²); terra 44,8 km² ±3%, acqua 19,2 km².
- Terra per regione (±10%): Corvaldo 3,5 a sud-ovest; Selvafonda 14 a ovest; Brughiere 8,5 al centro-est; Picchi 10 a nord, con una dorsale ovest verso sud; Specchio 5 a sud-est; Mare di Cenere 3,8 sulle isole periferiche.
- Grotta di Brace nella vallata della dorsale ovest: 800–1.200 m da Corvaldo, quota 300–450 m, raggiungibile a piedi, interno visitabile, piazzale per atterrare.
- Tempi (M2-R1 e M2-R2): in crociera 40–60 s tra regioni adiacenti e 2,5–3,7 min per attraversare il mondo; a piedi, riferimento misto (cammino nella storia, corsa negli spostamenti).
- Confini (M2-R5): limite rigido dentro la mesh di ±4.000 m, assistenza basata sul tempo che manca all'impatto, isole periferiche raggiungibili.

## Metodo
1. Misura con `node tests/map/measure.mjs`. Mai `--write` senza approvazione.
2. Le aree si campionano ogni 25 m, con controllo a 12,5 m; nell'obiettivo conta solo la terra emersa.
3. Ogni proposta riporta coordinate (nord = −z, est = +x), quote, distanze e pendenze.
