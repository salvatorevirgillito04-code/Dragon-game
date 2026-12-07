// Interruttore di sviluppo dei personaggi principali (F1.3).
// Disattivato di default. Si accende solo eseguendo il gioco senza build (APP_VERSION 'dev', ambienti di prova)
// e con ?dev=chars nell'indirizzo. Nell'APK (versione reale) è sempre spento e non viene mai salvato.
export function devCharsEnabled({ build = 'dev', search = '' } = {}) {
  if (build !== 'dev') return false;
  try { return new URLSearchParams(search).get('dev') === 'chars'; } catch { return false; }
}
