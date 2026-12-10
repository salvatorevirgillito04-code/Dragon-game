# Vaelmar – Il patto delle ali

Rispondi in italiano. Le regole di progetto stanno in `.claude/VAELMAR_REGOLE.md`: leggile all'inizio di ogni compito.

## Uso automatico degli strumenti di sviluppo
Senza aspettare che l'utente li nomini, usa ogni volta che il compito lo richiede:
- le skill `vaelmar-*` in `.claude/skills/`, una o più per compito (per esempio `vaelmar-test` per i test, `vaelmar-salvataggi` per lo stato, `vaelmar-world-design` per la mappa, `vaelmar-verifica-evidenze` prima di ogni report);
- i subagenti di `.claude/agents/`, solo quando il compito ha più parti indipendenti o serve un parere separato (per esempio `code-reviewer` dopo ogni modifica, `qa-engineer` per i collaudi, `technical-director` per i piani);
- gli script in `.claude/tools/` (validatore glTF, asset CC0, evidenze) e gli MCP `playwright` e `chrome-devtools` per le prove nel browser.

Scrivi in una riga quali stai usando. Chiedi conferma solo prima di azioni che costano denaro o crediti, che pubblicano o che eliminano qualcosa.

## Ramo
Sviluppo su `claude/rpg-open-world-dragon-game-adb1q4`.
