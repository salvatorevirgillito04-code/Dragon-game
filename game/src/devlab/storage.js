// Archivio isolato del laboratorio (F1.6): tutte le chiavi con il prefisso LAB_PREFIX. Le chiavi dei salvataggi
// normali (vaelmar-save-v1, vaelmar-save-v2.*, archivio, copie) non sono mai lette né scritte da qui.
export const LAB_PREFIX = 'vaelmar-lab-f1.6/';

export function prefixedStorage(base, prefix = LAB_PREFIX) {
  if (!base) return null;
  return {
    get: (k) => base.get(prefix + k), set: (k, v) => base.set(prefix + k, v), remove: (k) => base.remove(prefix + k),
    keys: () => base.keys().filter((k) => k.startsWith(prefix)).map((k) => k.slice(prefix.length)),
  };
}
