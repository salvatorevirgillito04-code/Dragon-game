# Test di Vaelmar

Requisiti: Node 18+ (usato: 22). Per i test nel browser: Playwright **1.63.0** con Chromium
(`npm install` installa la versione indicata in `package.json`; `node_modules/` non va nel repository).

| Comando | Cosa verifica |
|---|---|
| `npm test` · oppure `node --test 'tests/story/*.test.mjs' 'tests/save/*.test.mjs' 'tests/chars/*.test.mjs' 'tests/dialogue/*.test.mjs' 'tests/quests/*.test.mjs' 'tests/devlab/*.test.mjs'` | Motore narrativo, salvataggi, moduli puri dei personaggi e dei dialoghi, missioni, laboratorio F1.6 (passo Parla) sul director (F1.5: parità, migrazione, riavvii prima/dopo il commit, morte, interruzione, tempo scaduto, DT-6/DT-7, salvataggi precedenti) (unitari, Node puro) |
| `npm run test:chars` · `node tests/browser/chars.cjs` | Personaggi principali (F1.3): interruttore, attività, navigazione, interazione touch, regioni, risorse, prestazioni comparative, screenshot |
| `npm run test:dialogue` · `node tests/browser/dialogue.cjs` | Motore dialoghi (F1.4): apertura da T/PARLA/tocco, un gesto = un'azione, scorciatoie e conflitti, tutte le chiusure, input dopo la chiusura, fumetto/nome, interruttore spento, stato invariato (`ONLY=desk|touch|off`) |
| `npm run test:lab` · `node tests/browser/lab.cjs` | Missione tecnica F1.6 (`?dev=chars`): passo Parla, dialogo interrotto/chiuso, morte, riavvii, ricompensa unica; salvataggi normali identici passando da normale a prova e ritorno |
| `npm run test:saves` · `node tests/browser/saves.cjs` | Salvataggi nel browser con localStorage reale (B1–B8) |
| `npm run test:quests` · `node tests/browser/quests.cjs` | Regressione: tutte le missioni giocabili, valori finali |
| `npm run test:apk` · `node tests/browser/apk.cjs` | Asset dell'APK nel browser (profilo Pixel 7). Richiede prima `android/build.sh` |

Uscite (log, screenshot, esiti) in `$OUT`, altrimenti `<cartella temporanea>/vaelmar-tests`. Nessun file viene
scritto nel repository. Codice di uscita ≠ 0 se un caso fallisce.

Build Android: `ANDROID_JAR=… BUILD_TOOLS=… [VERSION_NAME=…] ./android/build.sh` (la versione dell'app nei
salvataggi è `VERSION_NAME`).

Valori di riferimento di `quests.cjs` (Vaelmar 0.8.2): m1.1 lvl 1 xp 98 monete 185 · m1.2 2/15/334 ·
m1.3 2/171/419 · m2.1 3/372/605 · s.corsa1 4/43/763 · s.corsa2 4/421/853 · s.corsa3 6/35/1175 ·
s.torri 8/218/1525 · s.uova 10/742/1923. Dal F1.5 le stesse missioni girano sul director: i valori non cambiano.

Interruttore di sviluppo dei personaggi principali: solo senza build e con `?dev=chars` nell'indirizzo
(`game/index.html?dev=chars`). Accende anche dialogo pilota (F1.4) e laboratorio F1.6. Nell'APK resta tutto spento anche con il parametro (verificato da `apk.cjs`).

I test nel browser e la prova degli asset dell'APK **non** sostituiscono il collaudo su telefono reale (DT-2, F1.7).
