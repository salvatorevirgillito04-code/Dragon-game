#!/usr/bin/env bash
# Costruisce l'APK di Vaelmar senza Android Studio.
# Requisiti: Java 17+, Node 18+, e l'Android SDK (platform android-34 e build-tools 34)
#   ANDROID_JAR=/percorso/android.jar  BUILD_TOOLS=/percorso/build-tools  ./android/build.sh
# Uscita: android/build/vaelmar.apk (firmato con chiave di debug, per installazione diretta)
set -euo pipefail
cd "$(dirname "$0")"
ROOT=$(cd .. && pwd)
: "${ANDROID_JAR:?imposta ANDROID_JAR}" "${BUILD_TOOLS:?imposta BUILD_TOOLS}"
VERSION_NAME=${VERSION_NAME:-0.8.2}; VERSION_CODE=${VERSION_CODE:-10}
B=build; rm -rf "$B"; mkdir -p "$B/assets/www" "$B/classes" "$B/dex"

echo "1/6 Impacchetto il gioco (un solo file JS; la WebView lo serve da https://appassets.androidplatform.net)"
npx --yes esbuild@0.24.0 "$ROOT/game/src/main.js" --bundle --format=iife --minify --target=es2020 \
  --alias:three="$ROOT/game/vendor/three.module.js" --define:__APP_VERSION__="\"$VERSION_NAME\"" --outfile="$B/assets/www/game.js" --log-level=warning
python3 - "$ROOT/game/index.html" "$B/assets/www/index.html" <<'PY'
import sys, re
s = open(sys.argv[1], encoding='utf-8').read()
s = re.sub(r'<script type="importmap">.*?</script>\n?', '', s, flags=re.S)
s = s.replace('<script type="module" src="./src/main.js"></script>', '<script src="game.js"></script>')
open(sys.argv[2], 'w', encoding='utf-8').write(s)
PY

cp -r "$ROOT/game/assets" "$B/assets/www/assets"

echo "2/6 Risorse"
"$BUILD_TOOLS/aapt2" compile --dir res -o "$B/res.zip"
"$BUILD_TOOLS/aapt2" link -o "$B/base.apk" -I "$ANDROID_JAR" --manifest AndroidManifest.xml "$B/res.zip" \
  -A "$B/assets" --min-sdk-version 24 --target-sdk-version 34 --version-code "$VERSION_CODE" --version-name "$VERSION_NAME" \
  -0 js -0 html

echo "3/6 Compilo Java"
javac -source 8 -target 8 -nowarn -bootclasspath "$ANDROID_JAR" -classpath "$ANDROID_JAR" -d "$B/classes" $(find src -name '*.java') 2>&1 | grep -v "warning:" || true

echo "4/6 Dex"
"$BUILD_TOOLS/d8" --release --min-api 24 --lib "$ANDROID_JAR" --output "$B/dex" $(find "$B/classes" -name '*.class')
(cd "$B/dex" && zip -q ../base.apk classes.dex)

echo "5/6 Allineo"
"$BUILD_TOOLS/zipalign" -p -f 4 "$B/base.apk" "$B/aligned.apk"

echo "6/6 Firmo (chiave di debug, fuori dal repository)"
KS=${KEYSTORE:-$HOME/.android/vaelmar-debug.keystore}
if [ ! -f "$KS" ]; then
  mkdir -p "$(dirname "$KS")"
  keytool -genkeypair -keystore "$KS" -storepass android -keypass android -alias debug -keyalg RSA -keysize 2048 \
    -validity 10000 -dname "CN=Vaelmar Debug" >/dev/null 2>&1
fi
"$BUILD_TOOLS/apksigner" sign --ks "$KS" --ks-pass pass:android --key-pass pass:android --ks-key-alias debug --out "$B/vaelmar.apk" "$B/aligned.apk"
"$BUILD_TOOLS/apksigner" verify "$B/vaelmar.apk"
ls -lh "$B/vaelmar.apk"
