// Adattatore dell'archivio (localStorage nel gioco, memoria nei test).
export const KEYS = {
  v1: 'vaelmar-save-v1',                 // originale v1: MAI scritto né cancellato da questo codice
  archive: 'vaelmar-v1-archive',         // copia della v1: scritta una sola volta, mai sovrascritta
  slot: (s) => `vaelmar-save-v2.${s}`,   // slot principali 'a' e 'b'
  backupPrefix: 'vaelmar-save-v2.backup.',
  quarantinePrefix: 'vaelmar-save-v2.quarantine.',
};
export const SLOTS = ['a', 'b'];

export const isQuota = (e) => !!e && (e.name === 'QuotaExceededError' || e.name === 'NS_ERROR_DOM_QUOTA_REACHED' || e.code === 22 || e.code === 1014);

export function browserStorage(ls = globalThis.localStorage) {
  try { const k = '__vaelmar_probe'; ls.setItem(k, '1'); ls.removeItem(k); } catch { return null; }
  return {
    get: (k) => ls.getItem(k), set: (k, v) => ls.setItem(k, v), remove: (k) => ls.removeItem(k),
    keys: () => { const out = []; for (let i = 0; i < ls.length; i++) out.push(ls.key(i)); return out; },
  };
}

// Archivio in memoria per i test. hooks.beforeSet(k, v, st) può lanciare (errore/crash) o ritornare
// 'skip'; hooks.get(k, v) può alterare la lettura. `quota` in caratteri (chiavi + valori).
export function memoryStorage({ quota = Infinity, hooks = {}, data } = {}) {
  const map = new Map(data ? Object.entries(data) : []);
  const used = () => { let n = 0; for (const [k, v] of map) n += k.length + v.length; return n; };
  const st = {
    map, hooks, writes: [],
    get: (k) => { const v = map.has(k) ? map.get(k) : null; return hooks.get ? hooks.get(k, v) : v; },
    set: (k, v) => {
      if (hooks.beforeSet && hooks.beforeSet(k, v, st) === 'skip') return;
      const prev = map.has(k) ? k.length + map.get(k).length : 0;
      if (used() - prev + k.length + v.length > quota) { const e = new Error('quota superata'); e.name = 'QuotaExceededError'; throw e; }
      map.set(k, v); st.writes.push(k);
    },
    remove: (k) => { map.delete(k); st.writes.push(`-${k}`); },
    keys: () => [...map.keys()],
    snapshot: () => Object.fromEntries(map),
  };
  return st;
}
