---
name: vaelmar-regressioni
description: "Controllo regressioni di Vaelmar: confronto prima/dopo, gruppi A/B, validatore, salvataggi, ordine degli indici. Usala prima di dichiarare chiusa una fase."
---

Prima leggi `.claude/VAELMAR_REGOLE.md`. Etichetta il lavoro con [F] fatto, [I] ipotesi, [P] proposta.

## Lista di controllo
1. `npm test` e B1–B6 verdi.
2. A1–A4: ogni differenza spiegata con la decisione che la giustifica.
3. Validatore OK.
4. Fixture V1_VET, V1_MID e V1_OLD migrate senza perdite.
5. Ordine e significato degli oggetti salvati per indice.
6. Nessun file fuori ambito modificato (controlla il diff).

## Condizioni di arresto
- Un test di B rosso, perdita di dati o una decisione mancante: fermati e riferisci.
