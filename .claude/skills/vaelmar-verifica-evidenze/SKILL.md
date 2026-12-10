---
name: vaelmar-verifica-evidenze
description: "Verifica delle evidenze in Vaelmar: ogni affermazione con fonte, comando o misura; distinzione tra installato, configurato, funzionante e non verificato. Usala prima di ogni report."
---

Prima leggi `.claude/VAELMAR_REGOLE.md`. Etichetta il lavoro con [F] fatto, [I] ipotesi, [P] proposta.

## Livelli
- **Installato**: il pacchetto o il file esiste.
- **Configurato**: compare in una configurazione.
- **Funzionante**: eseguito davvero con un risultato atteso, comando ed esito riportati.
- **Non verificato**: tutto il resto.

## Controlli
- `node .claude/tools/evidence.mjs [file...]`: ramo e HEAD letti dai file di .git (nessun comando git), SHA-256 dei file indicati.
- Per i test: comando ed esito copiati dall'output, non riassunti a memoria.
- Su Android: dati solo dal telefono; il browser con grafica software non conta.
