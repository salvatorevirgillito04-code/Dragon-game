# VAELMAR — Legami di Drago
### Documento di game design (GDD) · versione 0.1 · dicembre 2026

> RPG open world in terza persona sul volo in groppa ai draghi. Ispirato al *genere* "ragazzo/a e drago" (amicizia, volo, scoperta), ma con mondo, storia, personaggi, specie e nomi interamente originali: niente nomi, personaggi, luoghi o design presi da opere esistenti.
>
> Tabelle complete (missioni, livelli 1–100, costi della città): [`TABELLE.md`](TABELLE.md), generate dai dati del gioco.

---

## 1. Visione

**Pitch.** Sei l'apprendista del faro di Corvaldo, un villaggio di pescatori che da tre generazioni combatte i draghi. Dopo una tempesta trovi **Brace**, un giovane Ombravento nero. Insieme scoprite che le isole volanti di Vaelmar stanno cadendo, perché l'Ordine della Catena Muta incatena i draghi e strappa dal cielo le Pietre d'Aria. Volate, combattete e costruite la prima città di cavalieri, fino a ricucire il legame tra uomini e draghi.

**Pilastri**
1. **Il volo è il gioco.** Ogni sistema (missioni, corse, combattimento, esplorazione) si gioca volando. Velocità, picchiate, rasoterra sull'acqua e sopra il mare di nubi devono dare il brivido dei due video di riferimento.
2. **Un legame che cresce.** Il drago sale di livello con te, cambia aspetto, impara abilità; la città cresce con le tue scelte.
3. **Un mondo da leggere dall'alto.** Punti di riferimento visibili da lontano (faro, Rocca Sospesa, vulcano, picchi), segreti premiati.
4. **Dopo il finale non si spegne.** L'Era dei Cieli Aperti trasforma l'arcipelago in un mondo condiviso (multigiocatore) dove si continua a crescere fino al livello 100.

**Piattaforme.** Prototipo: browser (PC e telefono). Produzione: PC e console (vedi §11).
**Pubblico.** 12+, amanti di avventura e volo; sessioni da 15 minuti a ore.

## 2. Riferimenti dai video (cosa abbiamo ricreato)

| Video | Cosa si vede | Come entra nel gioco |
|---|---|---|
| 1 (≈53 s) | Drago nero con cavaliere dal **mantello rosso**, terza persona da dietro; lago calmo, **isole volanti**, galeone, salita **sopra il mare di nubi**, **linee di velocità**, avvitamenti, picchiate su boschi e fiumi | Modello Brace con cavaliere e mantello animato; Specchio di Nebbia con 12 isole volanti e la Rocca Sospesa; galeone dell'Ordine; strato di nubi a 950 m; linee di velocità e FOV dinamico; avvitamento Q/E; picchiata ad ali chiuse |
| 2 (≈10 s) | Volo **radente su un fiume** tra conifere e larici dorati, montagne innevate, **schizzi** sull'acqua, mirino circolare, **minimappa** e barre vita/stamina in basso a sinistra | Fiume di Selvafonda con valle, ghiaia e larici dorati; Picchi di Gelo; spruzzi d'acqua a pelo d'acqua; mirino circolare; HUD con minimappa, vita e stamina in basso a sinistra |

I video sono materiale di terzi (creator TikTok): ne abbiamo studiato le meccaniche e l'inquadratura, **non** abbiamo copiato il loro girato nel progetto.

## 3. Mondo: l'arcipelago di Vaelmar

Mappa giocabile 8 × 8 km (prototipo), oltre il confine le correnti riportano verso terra. In produzione: 16 × 16 km più lo strato del cielo.

| Regione | Carattere | Attività tipiche |
|---|---|---|
| **Corvaldo** | Villaggio sui fiordi a sud-ovest, faro bianco e rosso, porto | Città da costruire, missioni di personaggi, corsa del fiordo |
| **Selvafonda** | Foresta di conifere e larici dorati, fiume che scende al mare | Volo radente, salvataggi, il cacciatore Morven |
| **Specchio di Nebbia** | Grande lago con 12 isole volanti e la Rocca Sospesa | Corse tra le isole, galeone dell'Ordine, misteri della Radice |
| **Brughiere di Vento** | Colline aspre a est, rovine, correnti ascensionali | Puzzle di vento, osservatori, rune |
| **Picchi di Gelo** | Catena innevata a nord, monastero dei Silenti | Tormente, Brinala, infiltrazione |
| **Mare di Cenere** | Isola vulcanica a sud-est, fortezza della Catena Muta | Assalto finale, fonderie, colate di lava |
| **Radice del Cielo** | Sopra il mare di nubi (950 m e oltre) | Corsa delle nubi, battaglia finale, attività notturne |

## 4. Storia

**Premessa.** Le isole più antiche di Vaelmar galleggiano grazie alla Radice del Cielo, una rete di cristalli (Pietre d'Aria) cresciuta attorno al cuore di **Ytharis**, il Primo Drago. Draghi e umani, un tempo legati da un patto (il *Legame*: un respiro condiviso che rende entrambi più forti), sono in guerra da tre generazioni. L'**Ordine della Catena Muta** estrae le Pietre d'Aria per far volare i suoi galeoni-cielo e incatena i draghi con catene che spezzano il Legame.

**Personaggi**
- **Arin/Arya Velmund** (protagonista, nome e aspetto personalizzabili): apprendista del faro, cartografo/a.
- **Brace**: Ombravento nero con venature color brace, curioso, testardo, silenzioso in planata.
- **Nonna Ilse**: tessitrice di vele, custode delle vecchie storie del Legame.
- **Dagna Ferrospina**: la migliore cacciatrice del villaggio; prima rivale, poi compagna di volo.
- **Jarl Hakon Corvo**: capo di Corvaldo, pragmatico, diffidente.
- **Edric Velmund**: padre del protagonista, scomparso in mare. È vivo e naviga per l'Ordine: crede che le isole cadranno comunque e che solo le Pietre salveranno qualcuno.
- **Seren Vaul**: Gran Maestro della Catena Muta. Vuole un cielo senza draghi, governato dagli uomini.

**Struttura: 12 atti, 36 missioni, ~10 ore** (elenco completo con durate e PE in [`TABELLE.md`](TABELLE.md)).

| Atto | Titolo | Arco |
|---|---|---|
| I | Ali nella Tempesta | Primo volo con Brace; fiume di Selvafonda; la Rocca Sospesa e il mare di nubi |
| II | Vele Rosse | Il galeone dell'Ordine; una cucciola in catene; Dagna scopre il segreto |
| III | Il Consiglio del Jarl | Processo nella Sala Grande; prova dei Fiordi; nascono le Stalle |
| IV | La Mappa del Faro | Il diario di Edric; rovine del vento; il primo frammento della Radice (boss) |
| V | Selvafonda in Fiamme | L'Ordine brucia il bosco; salvataggio dei cuccioli; duello con Morven |
| VI | I Picchi di Gelo | Tormenta; monastero dei Silenti; la Regina Bianca (Brinala) |
| VII | La Verità di Edric | Inseguimento del galeone-cielo; il padre; **la scelta** (cambia il finale) |
| VIII | L'Isola che Cade | Un'isola precipita; sotto la Rocca; la voce di Ytharis |
| IX | L'Alleanza | Tre clan uniti; la flotta; il patto di fiamma |
| X | Mare di Cenere | Sbarco; fonderie di catene; Brace viene incatenato |
| XI | Il Legame Spezzato | Senza ali; il canto di Brace; fuga dalla fortezza |
| XII | La Radice del Cielo | Battaglia sopra le nubi; Seren Vaul; il nuovo canto ed epilogo |

**Finali.** Due varianti dell'epilogo in base alla scelta dell'Atto VII (Edric libero: si sacrifica per stabilizzare la Radice; Edric consegnato: guida la flotta degli esuli nel post-finale). Il mondo resta aperto in entrambi i casi.

## 5. Missioni secondarie: 60 missioni, ~15 ore

| Categoria | N. | Cosa si fa |
|---|---:|---|
| Corse aeree | 10 | Anelli a tempo: fiordo, isole, nubi, gola, pinnacoli, ghiaccio, lava, notturna, Gran Premio, rivincita |
| Storie di personaggi | 20 | Racconti brevi con scelte, che danno volto al mondo |
| Draghi | 12 | Trovare, calmare, liberare draghi selvatici (si uniscono alle Stalle) |
| Città | 8 | Materiali e progetti per far crescere Corvaldo |
| Leggende ed esplorazione | 8 | Rune, templi sommersi, grotte, il segreto della Radice |
| Collezione | 1 | Le Uova Perdute: 10 uova sparse per la mappa |
| Liberazione | 1 | Le Torri della Catena: 5 torri di vedetta da abbattere |

Le secondarie si sbloccano con l'atto della storia (corsa del fiordo dall'Atto I, Gran Premio dall'XI).

**Come stimiamo le durate.** Ogni missione ha una durata di progetto in minuti (tempo medio di un giocatore che non conosce il percorso, compresi spostamenti e un eventuale tentativo fallito). Somme verificate dallo script `game/tools/validate.mjs`: **storia 10,0 h · secondarie 15,4 h · totale 25,5 h**. Le durate reali vanno confermate nei playtest (§14) e corrette nei dati.

## 6. Progressione

### 6.1 Livelli del giocatore: 1 → 100, un premio a ogni livello
- **PE per salire** = 180 + 42 × livello^1,55 (liv. 1→2: 222 PE; 50→51: 18.237 PE; totale per il 100: ~2,06 milioni).
- **PE delle missioni** proporzionali a durata e livello atteso in quel punto della storia: ritmo di ~2,6 livelli/ora nelle prime 25 ore; l'85% dei PE viene dalle missioni, il 15% da esplorazione, uova, torri, città.
- **Ritmo verificato**: fine storia giocando solo le principali → **liv. ~40**; storia + secondarie + attività (25 h) → **liv. ~59**; dal 60 al 100 con il multigiocatore post-finale (~45 h).
- **Premi a ogni livello**: monete + 1 punto abilità sempre, più:
  - ogni **10** livelli: un **uovo di drago** (nuova specie) e 1 punto extra;
  - ogni **5**: un **progetto** per un edificio della città;
  - livelli pari: oggetti estetici (mantelli, selle, pitture);
  - livelli dispari: pacchi di materiali;
  - **15, 25, 35, 50, 65, 75, 85, 100**: titolo e **abilità speciale** (Virata Stretta, Picchiata Tonante, Doppio Soffio, Fiamma Blu, Scudo di Brace, Scia di Fuoco, Richiamo del Branco, Forma Ascesa).
- Tabella completa 1–100 in [`TABELLE.md`](TABELLE.md).

### 6.2 Il drago: livelli 1 → 50
- PE drago da distanza volata e missioni; per livello: +1% velocità, +2% stamina, +3% fuoco, +2,5% vita.
- Punti abilità da spendere su Ali, Polmoni, Fiamma (max 20 ciascuno).
- **10 specie** (una ogni 10 livelli): Ombravento, Scagliamare, Rocciafiamma, Brinala, Fulgorante, Vesprolume, Cardosilva, Sabbiarco, Nebulastro, Ytharide.

### 6.3 La città di Corvaldo: gradi 1 → 20
Sala Grande (+PE), Stalle dei Draghi (+PE drago, posti), Fucina (+danno), Mercato (+monete), Torre di Vedetta (rivela segreti sulla mappa), Porto (+materiali). In produzione anche Nido delle Uova e Arena dei Cieli. **Gradi 1–10 durante la storia, 11–20 nel post-finale**, con contributi del clan. Ogni grado cambia l'edificio a vista (piani, stendardi, tetto d'oro al 10).

### 6.4 Economia
Monete, legno, ferro, cristalli. Fonti: missioni, premi di livello, torri (ferro), uova (cristalli), Porto. Pozzi: edifici, estetica, allevamento (post-finale). Niente valuta premium nel design base: se mai ci sarà monetizzazione, solo estetica.

## 7. Gameplay

### 7.1 Volo (il cuore)
- **Crociera** ~50 m/s; **scatto** fino a ~115 m/s (consuma stamina); **picchiata** accelera fino a ~195 m/s con ali chiuse; **salita** rallenta.
- **Colpo d'ala** (Spazio): spinta verso l'alto, costa stamina.
- **Avvitamento** (Q/E): schivata laterale con 360°, invulnerabile ai dardi.
- **Frenata** (C): rallenta per manovre strette.
- **Rasoterra**: sopra l'acqua schizzi e scia; urti a terra o contro le isole tolgono vita.
- Telecamera da inseguimento con ritardo, FOV che si allarga con la velocità, linee di velocità, leggero rollio della camera in virata.

### 7.2 Combattimento
Soffio a proiettili (Clic/F); bersagli con punti vita; baliste e torri rispondono con dardi a lunga gittata da schivare. In produzione: specie con soffi elementali, boss in più fasi, duelli aerei con IA (inseguimento, aggiramento, ritirata).

### 7.3 Esplorazione
Scoperta delle regioni (PE), uova nascoste, torri, punti panoramici, segreti rivelati dalla Torre di Vedetta.

## 8. Post-finale: l'Era dei Cieli Aperti (multigiocatore)

Dopo l'Atto XII il mondo resta aperto e diventa **condiviso**:
- **Stormi cooperativi (2–8)**: incursioni contro le fortezze superstiti, cacce ai Titani del cielo, eventi mondiali settimanali.
- **Corse dei Cieli**: classifiche sulle 10 piste e gare in tempo reale fino a 8.
- **Città del clan**: gli edifici salgono dal grado 11 al 20 con contributi condivisi.
- **Allevamento e scambio** di uova, varianti di colore.
- Si continua a salire fino al **livello 100** (giocatore), **50** (drago), **grado 20** (edifici).

**Architettura prevista**: server autoritativo (il server decide posizioni, colpi e premi, il client predice e interpola), sessioni da 8 giocatori per istanza di mondo, aggiornamento a 20 Hz, progressione salvata nel cloud. Opzioni valutate: Unreal Dedicated Server o Unity + Netcode for GameObjects per la produzione; per un'anteprima web, server Node con WebSocket (es. Colyseus) e database Postgres (Supabase è già collegato al tuo account, ma creare un progetto può avere costi: va confermato prima).

## 9. Arte

- **Direzione**: illustrata-realistica, luce dorata del nord, atmosfera densa (foschia che dà profondità), colori saturi su cielo e acqua, il rosso del mantello come firma visiva.
- **Palette**: blu cielo/lago, verdi profondi dei boschi, oro dei larici e dei prati, grigio-bianco dei picchi, nero e brace per Brace e per l'Ordine (rosso scuro sulle vele).
- **Draghi**: silhouette leggibili da 200 m (ali a membrana frastagliata, corna, coda con pinna). Ogni specie: forma, colore e soffio diversi.
- **Prototipo**: tutto procedurale (geometrie low-poly, colori per vertice, nuvole a billboard, acqua con riflesso del sole). In produzione: modelli e animazioni fatti a mano, terreno a tile streaming, vegetazione con LOD.

## 10. Audio

- Vento che sale con velocità e quota, battiti d'ala sincronizzati con l'animazione, soffio, esplosioni, schizzi; musica d'ambiente modale (re minore) che diventa epica in combattimento.
- **Prototipo**: tutto sintetizzato in tempo reale (gratis, nessuna licenza).
- **Produzione**: effetti con ElevenLabs (già collegato), musica con licenza da Epidemic Sound o compositore; doppiaggio con voci originali. Generare file con questi servizi consuma crediti: prima va confermato.

## 11. Tecnica

**Prototipo (questo repository)**: JavaScript + three.js (incluso nel progetto, nessuna dipendenza esterna a runtime). Moduli: terreno analitico (`terrain.js`), mondo (`world.js`), volo e camera (`flight.js`), drago procedurale (`dragon.js`), missioni (`questsys.js`), stato e salvataggio locale (`state.js`), interfaccia (`ui.js`), audio (`audio.js`).

**Produzione consigliata**: **Unreal Engine 5** (open world con World Partition, Niagara per fuoco e nubi, Nanite per i paesaggi, server dedicati per il multigiocatore). Alternativa: Unity 6 (più leggero sui telefoni). Il prototipo web resta come banco di prova del volo e dei dati: storia, missioni e curve di progressione sono già in formato dati e si importano.

## 12. UX/UI

- HUD minimo: livello e PE in alto a sinistra; missione in alto a destra; minimappa, vita e stamina in basso a sinistra (come nel video 2); velocità, quota e regione in basso a destra; mirino circolare.
- Menu a schede: Diario, Mappa, Città, Drago, Livelli, Multigiocatore, Opzioni.
- Telefono: joystick virtuale, pulsanti grandi (Fuoco, Scatto, Su, Roll, Frena), menu ☰.
- Accessibilità: asse verticale invertibile, musica disattivabile; in produzione sottotitoli, daltonismo, rimappatura tasti, aiuto alla mira.

## 13. Produzione

**Realismo.** Un open world da 25 ore con multigiocatore è un progetto da studio: indicativamente **25–60 persone per 3–4 anni** (o 8–15 persone per 4–5 anni riducendo mappa e cinematiche). Non si costruisce in una singola sessione con l'IA: quello che c'è qui è la **pre-produzione** (design completo + prototipo giocabile del volo e dei sistemi).

| Fase | Contenuto | Uscita |
|---|---|---|
| 0. Pre-produzione (**fatto**) | GDD, dati di storia/missioni/livelli, prototipo del volo e dei sistemi | Questo repository |
| 1. Vertical slice | Atto I e II completi in motore di produzione, Corvaldo e Selvafonda in qualità finale | Demo per editori o crowdfunding |
| 2. Produzione storia | Atti III–XII, tutte le regioni, cinematiche | Alpha |
| 3. Secondarie e città | 60 secondarie, città 1–10, 10 specie | Beta |
| 4. Multigiocatore | Server, stormi, corse, clan, gradi 11–20, livelli 60–100 | Beta online |
| 5. Rifinitura e QA | Bilanciamento, prestazioni, localizzazione | Uscita 1.0 |

**Rischi principali**: costo dell'open world (mitigazione: mappa modulare per regioni); netcode del volo veloce (predizione e riconciliazione da prototipare presto); motion sickness (opzioni camera, FOV); somiglianza con opere esistenti (revisione legale di nomi e design).

## 14. QA

- `node game/tools/validate.mjs`: controlla che ogni anello sia sopra il terreno e fuori dalle isole, che le durate siano ~10/~25 h e calcola i livelli raggiunti.
- `node game/tools/gen-tables.mjs`: rigenera [`TABELLE.md`](TABELLE.md) dai dati.
- Giro automatico in browser (Playwright): completa tutte le missioni giocabili teletrasportando il drago sugli obiettivi; nell'ultimo giro: 9/9 completate, livello 10, uovo di Scagliamare schiuso, nessun errore in console.
- Da fare nei playtest: tempi reali per missione, difficoltà delle corse, leggibilità della minimappa al telefono, cadute di frame sui telefoni economici.

## 15. Stato del prototipo

**Giocabile ora**: volo completo (PC e touch), mondo 8×8 km con 6 regioni, 12 isole volanti e Rocca Sospesa, mare di nubi, fiume, lago, vulcano; 4 missioni della storia (Atto I completo + "Vele Rosse"), 3 corse, Le Uova Perdute, Le Torri della Catena; combattimento con baliste e torri che sparano; livelli 1–100 con tutti i premi; drago 1–50 con addestramento e 10 specie; città con 6 edifici e crescita visibile; salvataggio automatico locale; audio sintetizzato.

**Progettato ma non ancora giocabile**: missioni 2.2 → 12.3, 52 secondarie, dialoghi e cinematiche, boss, IA dei draghi selvatici e dei nemici in volo, multigiocatore (nessun server collegato), personalizzazione del cavaliere.
