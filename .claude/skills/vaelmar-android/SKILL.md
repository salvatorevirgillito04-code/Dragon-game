---
name: vaelmar-android
description: "Android per Vaelmar: APK WebView, firma, versionCode, origine dei salvataggi, protocollo di collaudo sull'OPPO Android 16 (M2-F3). Usala per build o collaudi autorizzati."
---

Prima leggi `.claude/VAELMAR_REGOLE.md`. Etichetta il lavoro con [F] fatto, [I] ipotesi, [P] proposta.

## Fatti
- `android/build.sh` richiede l'Android SDK (android-34, build-tools 34). Ripristino gratuito: `bash .claude/tools/android-sdk-setup.sh` → `/opt/android-sdk` (verificato il 10/12/2026: aapt2 2.19, d8 8.2.2, apksigner 0.9, adb 1.0.41, platform-tools 37.0.3; Java 21, Gradle 8.14.3). Il container è temporaneo: va rieseguito in ogni sessione nuova.
- `build.sh` crea una chiave di debug se manca (`:43-46`): non eseguirlo senza autorizzazione.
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
