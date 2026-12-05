# Vaelmar — Legami di Drago

RPG open world sul volo in groppa ai draghi. Mondo, storia, personaggi e specie sono originali.

- **Documento di design**: [`docs/GDD.md`](docs/GDD.md) (storia in 12 atti, 36 missioni principali ≈ 10 h, 60 secondarie ≈ 15 h, livelli 1–100 con premi, città, multigiocatore post-finale, piano di produzione)
- **Tabelle** (missioni, livelli 1–100, costi): [`docs/TABELLE.md`](docs/TABELLE.md), generate dai dati
- **Prototipo giocabile**: cartella [`game/`](game/) (browser, PC e telefono)

## Avviare il prototipo

I moduli JavaScript richiedono un piccolo server locale (aprire `index.html` con doppio clic non funziona):

```bash
cd game
python3 -m http.server 8000
# poi apri http://localhost:8000
```

## App Android (APK)

```bash
ANDROID_JAR=/percorso/android-34/android.jar BUILD_TOOLS=/percorso/build-tools/34.0.0 ./android/build.sh
# uscita: android/build/vaelmar.apk
```

L'app è una WebView a schermo intero, in orizzontale, che contiene il gioco (nessuna connessione necessaria). Il tasto Indietro apre il menu. Qualità grafica regolabile in Opzioni: alta 1080p, media 900p, bassa 720p (risoluzione interna sul lato corto, sempre fra 720p e 1080p). Se il telefono non regge, la risoluzione scende da sola a passi di 90 righe, mai sotto 720p, e risale quando c'è margine. Antialiasing sempre attivo. Luce ambientale dal cielo sui modelli (riflessi realistici su pelle, metallo e scaglie); in qualità alta drago e cavaliere usano texture a 2048 px; in alta e media c'è erba 3D mossa dal vento attorno al giocatore.

**A piedi:** premi **G** (o il pulsante SCENDI) per far atterrare il drago e scendere; il cavaliere cammina (WASD/joystick) o corre (Shift/CORRI) e il drago lo segue al fianco. **G**/SALI vicino al drago per risalire; se è lontano, lo chiami e arriva da te. Non si atterra su acqua, isole volanti o sopra le nubi.

**Città viva:** abitanti (contadine, fabbri, guardie, mercanti, bambini, anziani) camminano e si fermano per le vie di Corvaldo; gli edifici della città sono modelli 3D che crescono un po' a ogni grado.
I file del gioco sono serviti dalla WebView all'indirizzo interno `https://appassets.androidplatform.net/www/` (così le texture funzionano in WebGL).

## Grafica

Terreno con texture fotografiche (erba, roccia sui pendii, neve, sabbia, ghiaia del fiume) e abeti ricavati da un modello 3D vero,
fotografato da più lati e disegnato come sagome incrociate (leggere per il telefono).
Drago, cavaliere, galeone, torri, castello, case, faro e uova sono modelli 3D generati con Tripo 3D (`game/assets/models`);
se un file manca il gioco usa la versione semplice. Le ali del drago battono tramite shader, senza scheletro. Fonti e licenze in [CREDITS.md](CREDITS.md).

## Comandi

| PC | Telefono | Azione |
|---|---|---|
| Mouse / WASD | Joystick | Virata e quota |
| Shift | SCATTO | Scatto (consuma stamina) |
| Spazio | SU | Colpo d'ala verso l'alto |
| Clic / F | FUOCO | Soffio di fuoco |
| Q / E | ROLL | Avvitamento (schiva i dardi) |
| C | FRENA | Frenata |
| J · M · B · K · L | ☰ | Diario · Mappa · Città · Drago · Livelli |

## Strumenti

```bash
node game/tools/validate.mjs     # controlla anelli, durate (10/25 h) e ritmo dei livelli
node game/tools/gen-tables.mjs   # rigenera docs/TABELLE.md
```

three.js (licenza MIT) è incluso in `game/vendor/`.
