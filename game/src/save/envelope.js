// Involucro dei salvataggi v2. Il checksum copre formato, versione del formato, TUTTI i metadati e il payload.
// FNV-1a 32 bit rileva corruzioni accidentali (scritture troncate, bit alterati): NON è una protezione
// crittografica e non impedisce modifiche volontarie.
export const FORMAT = 'vaelmar-save';
export const FMT = 2;
export const MAX_PAYLOAD = 2_000_000; // caratteri
const KINDS = ['save', 'backup'];

export function fnv1a(str) {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  return (h >>> 0).toString(16).padStart(8, '0');
}
const sign = (fmt, meta, payload) => `fnv1a:${fnv1a(`${FORMAT}|${fmt}|${JSON.stringify(meta)}|${payload}`)}`;

// payloadStr = JSON già serializzato di { game, story } (serializzazione misurata a parte)
export function encode({ seq, savedAt, app, kind = 'save', schemas, contentVersion = null, origin = null, tx = null }, payloadStr) {
  // tx: identificativo stabile della scrittura (sessione.contatore), usato per la riconciliazione dei casi ambigui
  const meta = { seq, savedAt, app, kind, schemas: { game: schemas.game, story: schemas.story }, contentVersion, origin, tx, size: payloadStr.length };
  return JSON.stringify({ format: FORMAT, fmt: FMT, meta, checksum: sign(FMT, meta, payloadStr), payload: payloadStr });
}

const int = (x, min = 0) => Number.isSafeInteger(x) && x >= min;
const isObj = (x) => !!x && typeof x === 'object' && !Array.isArray(x);

function checkMeta(m, payload) {
  if (!isObj(m)) return 'metadati mancanti';
  if (!int(m.seq, 1)) return 'seq non valido';
  if (typeof m.savedAt !== 'number' || !Number.isFinite(m.savedAt) || m.savedAt < 0) return 'data non valida';
  if (typeof m.app !== 'string' || m.app.length > 40) return 'versione app non valida';
  if (!KINDS.includes(m.kind)) return 'tipo non valido';
  if (!isObj(m.schemas) || !int(m.schemas.game, 1) || !int(m.schemas.story, 1)) return 'versioni di schema non valide';
  if (m.contentVersion !== null && (typeof m.contentVersion !== 'string' || m.contentVersion.length > 40)) return 'versione contenuti non valida';
  if (m.origin !== null && !isObj(m.origin)) return 'origine non valida';
  if (m.tx !== undefined && m.tx !== null && (typeof m.tx !== 'string' || m.tx.length > 64)) return 'transazione non valida';
  if (m.size !== payload.length) return 'dimensione non corrispondente';
  if (payload.length > MAX_PAYLOAD) return 'payload troppo grande';
  return null;
}

// Esito: { status: 'empty' } · { status: 'corrupt', reason } · { status: 'future', reason }
//        · { status: 'ok', meta, data: { game, story }, payload }
export function decode(str, { gameSchema, storySchema }) {
  if (str === null || str === undefined) return { status: 'empty' };
  if (typeof str !== 'string') return { status: 'corrupt', reason: 'non è testo' };
  if (str.length > MAX_PAYLOAD + 8192) return { status: 'corrupt', reason: 'troppo grande' };
  let o; try { o = JSON.parse(str); } catch { return { status: 'corrupt', reason: 'JSON illeggibile' }; }
  if (!isObj(o) || o.format !== FORMAT) return { status: 'corrupt', reason: 'formato sconosciuto' };
  if (!int(o.fmt, 1)) return { status: 'corrupt', reason: 'versione del formato non valida' };
  if (o.fmt > FMT) return { status: 'future', reason: `formato ${o.fmt} più recente di ${FMT}` };
  if (o.fmt < FMT) return { status: 'corrupt', reason: `formato ${o.fmt} non supportato` };
  if (typeof o.payload !== 'string' || typeof o.checksum !== 'string') return { status: 'corrupt', reason: 'struttura incompleta' };
  if (!isObj(o.meta) || sign(o.fmt, o.meta, o.payload) !== o.checksum) return { status: 'corrupt', reason: 'checksum non corrispondente' };
  const bad = checkMeta(o.meta, o.payload);
  if (bad) return { status: 'corrupt', reason: bad };
  if (o.meta.schemas.game > gameSchema || o.meta.schemas.story > storySchema)
    return { status: 'future', reason: `schemi ${o.meta.schemas.game}/${o.meta.schemas.story} più recenti di ${gameSchema}/${storySchema}`, meta: o.meta };
  let data; try { data = JSON.parse(o.payload); } catch { return { status: 'corrupt', reason: 'payload illeggibile' }; }
  if (!isObj(data) || !isObj(data.game) || !isObj(data.story)) return { status: 'corrupt', reason: 'payload incompleto' };
  if (data.story.schema !== o.meta.schemas.story) return { status: 'corrupt', reason: 'schema narrativo incoerente' };
  return { status: 'ok', meta: o.meta, data, payload: o.payload };
}
