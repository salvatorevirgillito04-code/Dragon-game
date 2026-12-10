#!/usr/bin/env bash
# Firma un APK già allineato con la chiave ORIGINALE di Vaelmar e verifica il certificato.
#   VAELMAR_KS_PASS=<password>  BUILD_TOOLS=/percorso/build-tools  ./android/sign.sh <input-allineato.apk> <uscita.apk>
# Regole:
#  - la password arriva solo dalla variabile d'ambiente VAELMAR_KS_PASS (mai scritta qui, mai stampata);
#  - se il keystore manca NON ne crea uno nuovo: un APK con un'altra chiave non si aggiorna sul telefono;
#  - firma solo se il certificato è quello originale, e lo ricontrolla sull'APK firmato.
{ set +x; } 2>/dev/null  # mai tracciare: le espansioni mostrerebbero la password
set -euo pipefail

EXPECTED_CERT_SHA256=4b8d01339c22ad1233ade6bd093b0a07264708d14ca7d2caf97a9915ce129864
KS=${KEYSTORE:-$HOME/.android/vaelmar-debug.keystore}
ALIAS=${KEY_ALIAS:-debug}
IN=${1:?uso: sign.sh <input-allineato.apk> <uscita.apk>}
OUT=${2:?uso: sign.sh <input-allineato.apk> <uscita.apk>}
: "${BUILD_TOOLS:?imposta BUILD_TOOLS}"

fail() { echo "FIRMA RIFIUTATA: $*" >&2; exit 1; }
norm() { tr -d ': \t\r\n' | tr 'A-F' 'a-f'; }

[ -f "$KS" ] || fail "keystore non trovato ($KS). Non ne creo uno nuovo: ripristina quello originale dalla copia cifrata."
[ -n "${VAELMAR_KS_PASS:+impostata}" ] || fail "variabile VAELMAR_KS_PASS non impostata."
[ -f "$IN" ] || fail "APK di ingresso non trovato ($IN)."

# 1) il keystore deve contenere il certificato originale
ks_cert=$(keytool -list -v -keystore "$KS" -alias "$ALIAS" -storepass:env VAELMAR_KS_PASS 2>/dev/null \
  | grep -m1 -E '^\s*SHA256:' | sed 's/.*SHA256://' | norm) || true
[ -n "$ks_cert" ] || fail "impossibile leggere il keystore (password errata o alias '$ALIAS' assente)."
[ "$ks_cert" = "$EXPECTED_CERT_SHA256" ] || fail "il certificato del keystore non è quello originale."

# 2) firma (password passate per variabile d'ambiente, non sulla riga di comando)
"$BUILD_TOOLS/apksigner" sign --ks "$KS" --ks-key-alias "$ALIAS" \
  --ks-pass env:VAELMAR_KS_PASS --key-pass env:VAELMAR_KS_PASS --out "$OUT" "$IN"

# 3) l'APK firmato deve verificarsi e portare solo il certificato originale
certs=$("$BUILD_TOOLS/apksigner" verify --print-certs "$OUT" | grep -E 'certificate SHA-256 digest:' | sed 's/.*digest://' | norm | sort -u)
if [ "$certs" != "$EXPECTED_CERT_SHA256" ]; then rm -f "$OUT"; fail "l'APK firmato non porta il certificato originale."; fi
echo "Firma OK: certificato $EXPECTED_CERT_SHA256"
