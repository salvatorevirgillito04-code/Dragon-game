# Registro delle 45 decisioni approvate (completo al 10/12/2026)

Vincolanti per ogni agente e skill. Opzione ufficiale C per tutte, salvo M2.1 B, M2.6 A, M2-T4 D.
Fonte: `U` = testo dato dall'utente il 10/12/2026; `U+F` = opzione confermata dall'utente, contenuto già documentato nel file indicato.
Le quote e le superfici sono **obiettivi di progetto**, non valori misurati: le misure si fanno con `tests/map/measure.mjs`.

## M1 — Mondo
| ID | Opz. | Contenuto | Fonte |
|---|---|---|---|
| M1.1 | C | Mondo modulare ed espandibile: superficie iniziale 64 km² (8×8 km), predisposto per future espansioni; priorità a densità dei contenuti e prestazioni Android. | U |
| M1.2 | C | Isola principale e arcipelago secondario. Esplorazione terrestre prima del volo. | U |
| M1.3 | C | Geografia organica: Corvaldo sud-ovest, Selvafonda ovest, Brughiere centro-est, Picchi nord con dorsale occidentale, Specchio sud-est, Mare di Cenere isole periferiche. | U |
| M1.4 | C | Altimetria naturale progressiva, quote indicative: Corvaldo 0–120 m; Selvafonda 50–350; Brughiere 150–500; Picchi 400–1.400; Specchio 20–180; Mare di Cenere 0–700. Vallate, montagne, passi e percorsi terrestri naturali. | U |
| M1.5 | C | Sistema idrico naturale e funzionale: fiumi, laghi, cascate, ponti, guadi realmente attraversabili. | U |
| M1.6 | C | Insediamenti gerarchici: Corvaldo principale, borghi secondari, fattorie, rifugi, avamposti e rovine. | U |
| M1.7 | C | Arin trova e cura Brace nella stessa grotta montana nascosta, raggiungibile a piedi; 800–1.200 m, quota 300–450 m; interno visitabile. | U |
| M1.8 | C | Rete gerarchica naturale: strade principali tra insediamenti, sentieri regionali, percorsi nascosti. Almeno un percorso principale sicuro verso la grotta e una variante esplorativa opzionale. Percorsi terrestri utili anche dopo lo sblocco del volo. | U |
| M1.9 | C | Esplorazione terrestre immersiva e selettiva: camminata, corsa, salto, piccoli ostacoli, arrampicata selettiva, guadi, raccolta risorse, grotte, rovine, eventi dinamici. Niente fame/sete obbligatorie né arrampicata libera ovunque. | U |
| M1.10 | C | Volo realistico assistito: decollo, atterraggio, planata, picchiate, accelerazioni, correnti ascensionali, vento e turbolenze leggere, volo radente, combattimento aereo. Nessun consumo energetico obbligatorio per il volo ordinario. | U |
| M1.11 | C | Confini naturali progressivi, aggiornati da M2-R5 con protezione tecnica ibrida. | U |
| M1.12 | C | Progressione narrativa organica: il mondo si apre con storia, crescita di Arin, legame con Brace e capacità dei protagonisti. Nessun blocco regionale artificiale. Preservare 36 missioni principali, 60 secondarie e l'obiettivo di 10 ore di storia principale. | U |

## M2 — Revisione della mappa
| ID | Opz. | Contenuto | Fonte |
|---|---|---|---|
| M2.1 | B | 44,8 km² di terra, 19,2 km² di acqua (su 64 km²). | U |
| M2.2 | C | Terra per regione: Corvaldo 3,5 km²; Selvafonda 14; Brughiere 8,5; Picchi 10; Specchio 5; Mare di Cenere 3,8. | U |
| M2.3 | C | Esplorazione dinamica e bilanciata; tempi aggiornati da M2-R1/R2; velocità esistenti conservate; movimento ed esplorazione distinti. | U |
| M2.4 | C | Vegetazione naturale, deterministica e adattiva per bioma; LOD; nessun blocco di sentieri o ingressi. | U |
| M2.5 | C | Caricamento dinamico e predittivo; gestione memoria; dettagli per distanza; precaricamento per velocità e direzione. | U |
| M2.6 | A | Modifica diretta della mappa esistente, niente prototipo parallelo. | U |
| M2.7 | C | Collaudo rigoroso: consegna bloccata con regressioni o verifiche obbligatorie mancanti. | U |
| M2.8 | C | Implementazione futura autonoma e progressiva per fasi, con verifiche, correzioni, arresto davanti a impedimenti dimostrati o decisioni non autorizzate. Approvazione definitiva riservata all'utente. | U |

## M2-T — Tecnica e collaudo
| ID | Opz. | Contenuto | Fonte |
|---|---|---|---|
| M2-T1 | C | Riposizionamento selettivo e controllato, preservando ID, indici e collegamenti narrativi (tabella di corrispondenza delle coordinate). | U |
| M2-T2 | C | Tolleranza relativa ±3% sulla terra complessiva e ±10% su ogni regione, rispettate simultaneamente. | U |
| M2-T3 | C | Profili adattivi; FPS medi / 1% low: basso 30/24, medio 45/36, alto 60/45; ≥ 30 min per profilo, memoria e stabilità. | U |
| M2-T4 | D | Nessun backup, archivio di sicurezza o nuovo punto di ripristino. | U |
| M2-T5 | C | Collaudo automatico, geometrico, funzionale, visivo, prestazionale, su Android reale, e approvazione personale. | U |

## M2-R — Riferimenti di gioco
| ID | Opz. | Contenuto | Fonte |
|---|---|---|---|
| M2-R1 | C | Tempi in volo: crociera 40–60 s tra regioni adiacenti, 2,5–3,7 min per attraversare il mondo. | U+F `skills/vaelmar-world-design:12` |
| M2-R2 | C | Tempi a piedi: riferimento misto (cammino nella storia, corsa negli spostamenti). | U+F `skills/vaelmar-world-design:12` |
| M2-R3 | C | Dorsale ovest dei Picchi verso sud; grotta nella sua vallata, con piazzale per atterrare. | U+F `skills/vaelmar-world-design:10-11` |
| M2-R4 | C | Incontro e cure di Brace nella stessa grotta, raggiungibile a piedi. | U+F `VAELMAR_REGOLE.md` |
| M2-R5 | C | Limite rigido dentro la mesh di ±4.000 m; assistenza in base al tempo all'impatto; isole periferiche raggiungibili. | U+F `skills/vaelmar-world-design:13` |

## M2-F — Fondamenta
| ID | Opz. | Contenuto | Fonte |
|---|---|---|---|
| M2-F1 | C | Sequenza `intro` prima di m1.1: Arin parte a piedi da Corvaldo, trova Brace ferito, lo cura, nasce il legame. | U+F `skills/vaelmar-narrativa` |
| M2-F2 | C | Identità e specie separate; Brace non cambia specie; nuovi draghi tramite missioni; numero, abilità, cavalcabilità e sblocco non decisi in autonomia. | U+F `skills/vaelmar-draghi` |
| M2-F3 | C | Protocollo Android: ≥ 30 min per profilo su percorso fisso, FPS medi e 1% low, calore primi/ultimi 5 min, certificazione solo sul dispositivo provato. | U+F `skills/vaelmar-android` |

## M2-D / M2-S — Draghi
| ID | Opz. | Contenuto | Fonte |
|---|---|---|---|
| M2-D1 | C | Le uova dei livelli 10–90 diventano ricompense miste (risorse, equipaggiamento, abilità, potenziamenti); singole ricompense da definire. | U |
| M2-D2 | C | Migrazione conservativa dei veterani: Brace torna Ombravento con livello, XP e potenziamenti; sblocchi storici registrati a parte, nessun drago assegnato. | U |
| M2-S1 | C | Ombravento: conservare ed evolvere. | U |
| M2-S2 | C | Scagliamare: conservare ed evolvere. | U |
| M2-S3 | C | Rocciafiamma: conservare ed evolvere. | U |
| M2-S4 | C | Brinala: conservare ed evolvere. | U |
| M2-S5 | C | Fulgorante: conservare ed evolvere. | U |
| M2-S6 | C | Vesprolume: conservare ed evolvere. | U |
| M2-S7 | C | Cardosilva: conservare ed evolvere. | U |
| M2-S8 | C | Sabbiarco: conservare ed evolvere. | U |
| M2-S9 | C | Nebulastro: conservare ed evolvere. | U |
| M2-S10 | C | Ytharide: conservare ed evolvere. | U |

Comune a M2-S1–S10: modelli 3D distintivi, anatomie, animazioni e abilità coerenti; identità separata dalla specie; altri draghi
introdotti con missioni principali e secondarie; nessuna caratteristica definitiva non approvata.

## Coerenza tra decisioni (verificata il 10/12/2026)
- M1.1 + M2.1 + M2.2: 64 km² = 44,8 + 19,2; la somma delle regioni M2.2 è 44,8 km². Coerenti.
- M1.7 = M2-R3/R4 sulla grotta; M2-T3 = M2-F3 sulle soglie; M1.11 ↔ M2-R5.
- M1.10 e il codice attuale: la stamina (`game/src/flight.js:43-57,123`) si consuma solo per scatto, colpo d'ala e avvitamento; il volo ordinario non consuma energia. Coerente.
- M1.12 ("nessun blocco regionale artificiale") e M2-R5: il limite rigido è solo il bordo del mondo, non tra regioni.
- M2-T4 (chiarito dall'utente il 10/12/2026): vieta i backup del progetto, **non** le protezioni automatiche dei salvataggi dei giocatori (copie verificate di F1.2 per "Nuova partita" e "Ripristino"), che restano integralmente.
