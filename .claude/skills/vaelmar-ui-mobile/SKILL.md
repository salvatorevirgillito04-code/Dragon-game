---
name: vaelmar-ui-mobile
description: "UI mobile di Vaelmar: HUD, comandi touch, menu diario/drago, avvisi di confine, leggibilità su smartphone. Usala per interfacce."
---

Prima leggi `.claude/VAELMAR_REGOLE.md`. Etichetta il lavoro con [F] fatto, [I] ipotesi, [P] proposta.

## Fatti
- File: `ui.js`, `saveui.js`, `input.js`, `game/index.html`.
- Avviso di confine attuale (`ui.js:81`): 'Le correnti ti riportano verso l'arcipelago…'.

## Regole
- Bersagli touch di almeno 48 dp; testi leggibili a 720p (profilo basso).
- Verifica con Playwright MCP o Chrome DevTools MCP emulando un telefono: è [F] solo per il browser, non per il dispositivo.
- Per il design generale usa anthropic-skills:ui-ux-pro-max.
