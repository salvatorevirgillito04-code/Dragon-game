---
name: vaelmar-android
description: "Android per Vaelmar: APK WebView, firma, versionCode, origine dei salvataggi, protocollo di collaudo sull'OPPO Android 16 (M2-F3). Usala per build o collaudi autorizzati."
---

Prima leggi `.claude/VAELMAR_REGOLE.md`. Etichetta il lavoro con [F] fatto, [I] ipotesi, [P] proposta.

## Fatti
- `android/build.sh` richiede l'Android SDK (android-34, build-tools 34). Nel container non ci sono né SDK né adb (verificato il 9/12/2026).
- Origine dei salvataggi: `https://appassets.androidplatform.net`.
- versionCode: 0.8.1 = 9; 0.8.2 = 10.

## Protocollo M2-F3
- Almeno 30 minuti per profilo, su un percorso fisso.
- FPS medi = fotogrammi diviso tempo; 1% low = 1000 diviso la media dell'1% dei tempi più lenti (ms).
- Soglie: basso 30/24, medio 45/36, alto 60/45.
- Calore: confronto tra i primi e gli ultimi 5 minuti.
- Certifica solo i profili conformi, e solo sul dispositivo provato.

## Divieti
- Keystore mai aperto, copiato o esportato; niente build o installazioni senza autorizzazione.
