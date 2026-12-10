#!/usr/bin/env bash
# Ripristina gratuitamente l'Android SDK minimo per android/build.sh in un container nuovo (idempotente).
# Uso: bash .claude/tools/android-sdk-setup.sh [cartella]   (predefinita /opt/android-sdk)
# Installa solo: cmdline-tools 24.0, platform-tools, platforms;android-34, build-tools;34.0.0.
# Non crea chiavi di firma, non compila, non tocca file del progetto.
# Licenza: Android SDK License Agreement (https://developer.android.com/studio/terms), accettata da chi esegue lo script.
set -euo pipefail
SDK="${1:-/opt/android-sdk}"
ZIP=commandlinetools-linux-17093898_latest.zip
SHA1=004febf4fc1c08a429c3a8bb9811ce5b48c69652   # da dl.google.com/android/repository/repository2-3.xml (10/12/2026)
SM="$SDK/cmdline-tools/latest/bin/sdkmanager"
if [ ! -x "$SM" ]; then
  T=$(mktemp -d); trap 'rm -rf "$T"' EXIT
  curl -sSfLo "$T/clt.zip" "https://dl.google.com/android/repository/$ZIP"
  echo "$SHA1  $T/clt.zip" | sha1sum -c -
  mkdir -p "$SDK/cmdline-tools"
  unzip -q "$T/clt.zip" -d "$T/x"
  mv "$T/x/cmdline-tools" "$SDK/cmdline-tools/latest"
fi
"$SM" --sdk_root="$SDK" "platform-tools" "platforms;android-34" "build-tools;34.0.0" < <(yes) >/dev/null 2>&1
BT="$SDK/build-tools/34.0.0"
for t in aapt2 d8 zipalign apksigner; do [ -x "$BT/$t" ] || { echo "MANCA $t"; exit 1; }; done
[ -f "$SDK/platforms/android-34/android.jar" ] || { echo "MANCA android.jar"; exit 1; }
echo "SDK pronto in $SDK"
echo "Per android/build.sh:  export ANDROID_HOME=$SDK ANDROID_JAR=$SDK/platforms/android-34/android.jar BUILD_TOOLS=$BT"
