---
name: vaelmar-ottimizzazione-token
description: "Ottimizzazione dei token nel lavoro su Vaelmar: letture mirate, niente ripetizioni, subagenti solo quando servono. Usala per compiti lunghi."
---

Prima leggi `.claude/VAELMAR_REGOLE.md`. Etichetta il lavoro con [F] fatto, [I] ipotesi, [P] proposta.

## Regole
- Leggi con grep o sed le righe utili, non file interi.
- Non rileggere ciò che è già stato verificato in questo compito.
- Report brevi: tabelle e fatti con file e riga; niente riepiloghi ripetuti.
- Subagenti solo per lavoro parallelo reale o competenze distinte.
- Preferisci gli script locali (`.claude/tools`) agli MCP quando danno lo stesso risultato.
