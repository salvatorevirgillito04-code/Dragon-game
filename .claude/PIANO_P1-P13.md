# Piano esecutivo P1–P13 (originale ripristinato, aggiornato al 10/12/2026 con 45/45 decisioni)

Stato: **nessuna fase autorizzata all'implementazione.** Ogni fase parte solo con un via libera esplicito.
Decisioni: `.claude/DECISIONI.md` (45/45 complete). Quote e superfici sono obiettivi, non misure.

## Criteri comuni (M2.7, M2.8, M2-T5)
- `npm test` verde; `node --test 'tests/map/*.test.mjs'` con B1–B6 verdi; `node game/tools/validate.mjs` OK; fixture v1/v2 migrate senza perdite.
- A1–A4 cambiano solo da P2; `baseline.json` si riscrive (`measure.mjs --write`) solo dopo approvazione della nuova mappa.
- Revisione `code-reviewer` e collaudo `qa-engineer` indipendenti; collaudo geometrico, funzionale, visivo, prestazionale; approvazione personale dell'utente.
- Modifica diretta della mappa esistente, niente prototipo parallelo (M2.6). Nessun backup (M2-T4).
- Avanzamento per fasi, con verifiche e correzioni; arresto davanti a impedimenti dimostrati o decisioni non autorizzate; approvazione definitiva dell'utente (M2.8).
- Protezioni automatiche dei salvataggi dei giocatori mantenute integralmente (M2-T4 riguarda solo i backup del progetto).

## Fasi
| Fase | Contenuto | Decisioni | Dipende da | Accettazione | Arresto se |
|---|---|---|---|---|---|
| P1 | Terreno a tessere 500 m (16×16), 3 LOD, bordi abbassati; prima riorganizzazione con `heightAt` invariata; struttura modulare espandibile | M1.1, M2.5 (base), M2-T3 | — | A1–A4 invariati; FPS non peggiori nel browser | A1–A4 cambiano |
| P2 | Geografia e regioni: isola principale e arcipelago, forme e altimetria, dorsale ovest | M1.1, M1.2, M1.3, M1.4, M2.1, M2.2, M2-T2, M2-R3, M2.6 | P1 | 64 km²; terra 44,8 km² ±3% **e** ogni regione ±10% (M2-T2, simultanee); quote misurate confrontate con gli intervalli indicativi di M1.4; vallate e passi percorribili a piedi; nomi delle 6 regioni invariati; nuova `baseline.json` approvata | serve una regione o un nome nuovo; una tolleranza non è rispettabile |
| P3 | Idrologia e guadi: `hydro.js`, fiumi in discesa, laghi in quota, cascate, ponti, guadi ≤ 0,6 m, `waterLevelAt` | M1.5 | P2 | fiumi monotoni; ogni guado attraversabile a piedi; mare a 0 | un percorso a piedi resta tagliato |
| P4 | Confini ibridi: naturali e progressivi, limite rigido ±4.000 m, assistenza a tempo d'impatto | M1.11, M2-R5 | P2 | isole periferiche raggiungibili; nessun oggetto oltre il limite | il limite taglia oggetti salvati |
| P5 | Oggetti, coordinate e insediamenti: Corvaldo, borghi, fattorie, rifugi, avamposti, rovine; strade principali tra insediamenti; riposizionamento selettivo con tabella di corrispondenza | M1.6, M1.8, M2-T1 | P2, P3 | stesso numero e ordine di uova, torri, isole, edifici; ID, indici e collegamenti narrativi delle missioni invariati (B1–B6) | cambia un indice, un ID o un collegamento narrativo |
| P6 | Grotta di Brace (interno visitabile, piazzale) e navigazione a piedi: sentieri regionali, percorsi nascosti | M1.7, M1.8, M2-R3, M2-R4 | P2, P3, P5 | grotta a 800–1.200 m da Corvaldo, quota 300–450 m; almeno un percorso principale sicuro e una variante esplorativa opzionale, misurati | la grotta non è raggiungibile a piedi |
| P7 | Introduzione narrativa e salvataggi: `intro`, guardie Brace/volo (DT-17), posizioni Arin/Brace separate (`main.js:216` `savePos`), migrazione | M1.2, M1.12, M2-F1, M2-R4, M2-T1 | P6 | esplorazione a piedi prima del volo; sblocchi solo da storia e capacità, nessun blocco regionale; m1.1 invariata e completabile da partita nuova; v1/v2 migrati senza perdite | perdita di dati; m1.1 impossibile; una protezione automatica dei salvataggi verrebbe tolta |
| P8 | Meccaniche terrestri: camminata, corsa, salto, piccoli ostacoli, arrampicata selettiva, guadi, raccolta, grotte, rovine, eventi dinamici; tempi a piedi | M1.8, M1.9, M2.3, M2-R2 | P3, P6 | velocità esistenti conservate (2,7 / 8,5 m/s); tempi a piedi misurati; nessuna fame/sete obbligatoria; arrampicata solo nei punti scelti; percorsi utili anche dopo il volo | servono velocità nuove non approvate |
| P9 | Meccaniche aeree: decollo, atterraggio, planata, picchiate, accelerazioni, correnti ascensionali, vento e turbolenze leggere, volo radente, combattimento | M1.10, M1.12, M2.3, M2-R1 | P4, P7 | crociera 40–60 s tra regioni adiacenti, 2,5–3,7 min per il mondo; velocità conservate; volo ordinario senza consumo di energia (stamina solo per scatto, colpo d'ala, avvitamento: `flight.js:43-57,123`) | i tempi escono dagli intervalli |
| P10 | Architettura multidrago, migrazione veterani e ricompense dei livelli 10–90 | M2-F2, M2-D1, M2-D2, M2-S1–S10 (struttura) | P7 | `V1_VET` → Brace Ombravento con livello/XP/potenziamenti; sblocchi storici registrati, nessun drago assegnato; Brace non può più cambiare specie (`state.js:102`); nessuna ricompensa doppia | serve un contenuto non approvato |
| P11 | Vegetazione per bioma, deterministica, con LOD, senza blocchi di sentieri o ingressi | M2.4 | P2, P5, P6 | sentieri e ingressi liberi (test geometrico); FPS nei profili | un ingresso o un sentiero è bloccato |
| P12 | Caricamento predittivo: per distanza, velocità e direzione; gestione memoria | M2.5 | P1, P11 | nessun buco visibile alla velocità massima (406,7 m/s); memoria stabile | memoria in crescita continua |
| P13 | Collaudo finale: automatico, geometrico, funzionale, visivo, prestazionale, Android reale (F1.7: DT-2, DT-13, DT-16), approvazione personale | M1.1, M1.12, M2.7, M2.8, M2-T3, M2-T5, M2-F3 | tutte | profili basso 30/24, medio 45/36, alto 60/45; ≥ 30 min per profilo sull'OPPO; 36 principali e 60 secondarie invariate; stima della durata della storia principale confrontata con l'obiettivo di 10 ore | manca l'autorizzazione a build/installazione |

## Attività coordinata con P10: progettazione artistica e funzionale delle 10 specie
Non è una fase: corre in parallelo a P10 e non sostituisce nessuna fase.
- **Struttura (P10, implementabile con via libera):** registro dei draghi, identità ≠ specie, stato per drago, sblocchi storici, ricompense miste con valori segnaposto.
- **Contenuti (solo progetto, approvazione per specie):** schede di Ombravento, Scagliamare, Rocciafiamma, Brinala, Fulgorante, Vesprolume, Cardosilva, Sabbiarco, Nebulastro, Ytharide: anatomia, silhouette, movimento, abilità candidate, brief per modello e animazioni, missioni di introduzione proposte (tra le esistenti, senza nuovi ID). Ogni scheda separa [F] codice attuale da [P] proposta.
- **Produzione** (modelli GLB, rig, animazioni): solo dopo l'approvazione della scheda e con crediti autorizzati.

## Matrice agenti / skill / strumenti
Agenti autori al massimo 3 per fase; `code-reviewer` e `qa-engineer` si aggiungono sempre e non contano nel limite.

| Fase | Agenti autori | Skill | Strumenti |
|---|---|---|---|
| P1 | graphics-engineer, technical-director | vaelmar-terreno, vaelmar-shader, vaelmar-regressioni | tests/map, chrome-devtools (performance) |
| P2 | world-designer, graphics-engineer | vaelmar-world-design, vaelmar-terreno, vaelmar-materiali | `measure.mjs` (lettura), playwright |
| P3 | world-designer, graphics-engineer | vaelmar-idrologia, vaelmar-shader, vaelmar-fisica | tests/map, playwright |
| P4 | gameplay-engineer, ui-ux-designer | vaelmar-fisica, vaelmar-ui-mobile, vaelmar-world-design | playwright |
| P5 | world-designer, gameplay-engineer, 3d-artist | vaelmar-world-design, vaelmar-missioni, vaelmar-modellazione-3d | `validate.mjs`, `gltf-validate.mjs`, tests/map B |
| P6 | world-designer, gameplay-engineer, 3d-artist | vaelmar-world-design, vaelmar-npc, vaelmar-modellazione-3d | `runtime.cjs`, playwright |
| P7 | narrative-designer, gameplay-engineer | vaelmar-narrativa, vaelmar-salvataggi, vaelmar-missioni | tests/story, tests/save, playwright |
| P8 | game-designer, gameplay-engineer, animation-engineer | vaelmar-fisica, vaelmar-animazioni, vaelmar-ui-mobile | tests/map, playwright |
| P9 | game-designer, gameplay-engineer, animation-engineer | vaelmar-fisica, vaelmar-animazioni, vaelmar-draghi | tests/map, playwright |
| P10 | technical-director, gameplay-engineer, game-designer | vaelmar-draghi, vaelmar-salvataggi, vaelmar-missioni | tests/save (`V1_VET`), `validate.mjs` |
| P10-specie | dragon-designer, art-director, narrative-designer | vaelmar-draghi, vaelmar-modellazione-3d, vaelmar-rigging, vaelmar-licenze | riferimenti CC0 (`assets.mjs`); nessun credito |
| P11 | graphics-engineer, art-director | vaelmar-materiali, vaelmar-ottimizzazione-asset, vaelmar-shader | `assets.mjs`, chrome-devtools |
| P12 | graphics-engineer, technical-director | vaelmar-terreno, vaelmar-ottimizzazione-asset | chrome-devtools (memoria, performance) |
| P13 | android-engineer, release-engineer | vaelmar-android, vaelmar-test, vaelmar-regressioni, vaelmar-verifica-evidenze | Android SDK (`android-sdk-setup.sh`), OPPO Android 16 |

Trasversali: vaelmar-memoria-progettuale (inizio), vaelmar-ottimizzazione-token (compiti lunghi), vaelmar-verifica-evidenze (report), vaelmar-audio (quando un compito tocca il suono), `node .claude/tools/infra-check.mjs`.
