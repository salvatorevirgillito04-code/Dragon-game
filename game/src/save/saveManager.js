// Gestore dei salvataggi v2: caricamento con priorità, migrazione dalla v1, scrittura A/B con rilettura,
// quarantena, copie di sicurezza (reset e ripristino), modalità sola lettura e solo memoria.
//
// Priorità di caricamento: 1) slot v2 valido con seq più alto · 2) l'altro slot valido ·
// se nessuno slot è valido: senza danni → migrazione v1 o partita nuova; con slot danneggiati → SCELTA del giocatore
// (v1, archivio v1, copie di sicurezza, partita nuova, annulla). Un formato futuro → sola lettura: nessuna scrittura.
// Regole: la chiave v1 non viene mai scritta né cancellata; l'archivio v1 è scritto una sola volta; nessun dato
// recuperabile viene sovrascritto o cancellato in automatico (quarantena prima del riuso di uno slot danneggiato;
// se la quarantena non riesce lo slot resta intatto e il salvataggio non avviene).
import { KEYS, SLOTS, isQuota } from './storage.js';
import { encode, decode, fnv1a } from './envelope.js';
import { GAME_SCHEMA, migrateGame, checkGame } from './gameSchema.js';
import { parseV1, migrateV1 } from './migrateV1.js';
import { STORY_SCHEMA, createStoryState, migrateStoryState, checkShape } from '../story/core/state.js';

const clock = () => (globalThis.performance?.now ? performance.now() : Date.now());
const r3 = (x) => Math.round(x * 1000) / 1000;

export class SaveManager {
  constructor({ storage, defaults, contentVersion, app = 'dev', now = () => Date.now(), maxBackups = 3, maxQuarantine = 3 }) {
    this.st = storage; this.defaults = defaults; this.contentVersion = contentVersion; this.app = app; this.now = now;
    this.maxBackups = maxBackups; this.maxQuarantine = maxQuarantine;
    this.mode = storage ? 'normal' : 'memory'; // normal | readonly | memory
    this.seq = 0; this.latest = null;
    this.slots = { a: { status: 'empty' }, b: { status: 'empty' } }; // ultimo esito noto di ogni slot
    this.status = 'ok'; this.lastError = null; this.timings = [];
    // C1: ogni scrittura ha un id stabile; una scrittura ambigua resta "in sospeso" finché la riconciliazione non decide
    this.session = `${Math.floor(now()).toString(36)}-${Math.random().toString(36).slice(2, 8)}`; this.txCounter = 0;
    this.pending = null; // { slot, seq, tx, payloadStr, op: 'autosave'|'transaction', misses, outcome? }
  }
  schemas() { return { game: GAME_SCHEMA, story: STORY_SCHEMA }; }
  fresh() { return { game: this.defaults(), story: createStoryState({ contentVersion: this.contentVersion }) }; }
  _dec(raw) { return decode(raw, { gameSchema: GAME_SCHEMA, storySchema: STORY_SCHEMA }); }
  _get(k) { try { return { ok: true, v: this.st.get(k) }; } catch (e) { return { ok: false, e }; } }

  // Dati decodificati → stato pronto per il gioco (migrazioni di schema + controllo di forma)
  _prepare(data, meta) {
    const game = migrateGame({ ...this.defaults(), ...data.game }, meta.schemas.game);
    const story = migrateStoryState(data.story);
    const errs = [...checkGame(game), ...checkShape(story)];
    if (errs.length) throw new Error(errs.join('; '));
    return { game, story };
  }
  _readSlot(s) {
    const r = this._get(KEYS.slot(s));
    if (!r.ok) return { status: 'corrupt', reason: 'lettura non riuscita', unreadable: true };
    const d = this._dec(r.v);
    if (d.status !== 'ok') return { ...d, raw: r.v };
    try { return { ...d, raw: r.v, prepared: this._prepare(d.data, d.meta) }; }
    catch (e) { return { status: 'corrupt', reason: `contenuto non valido: ${e.message}`, raw: r.v }; }
  }

  // Caricamento ---------------------------------------------------------------------------------------------
  load() {
    if (this.mode === 'memory') return { status: 'memory', ...this.fresh(), notes: ['Archivio del dispositivo non disponibile: i progressi non verranno salvati.'] };
    const notes = [];
    for (const s of SLOTS) this.slots[s] = this._readSlot(s);
    const ok = SLOTS.filter((s) => this.slots[s].status === 'ok')
      .sort((x, y) => this.slots[y].meta.seq - this.slots[x].meta.seq || this.slots[y].meta.savedAt - this.slots[x].meta.savedAt || (x < y ? -1 : 1));

    if (SLOTS.some((s) => this.slots[s].status === 'future')) {
      this.mode = 'readonly';
      return { status: 'incompatible', ...(ok.length ? this.slots[ok[0]].prepared : this.fresh()),
        notes: ['Questo salvataggio viene da una versione più recente del gioco. Aggiorna l\'app: finché non lo fai, non viene salvato nulla.'] };
    }
    if (ok.length === 2 && this.slots.a.meta.seq === this.slots.b.meta.seq && this.slots.a.payload !== this.slots.b.payload) {
      this.slots[ok[1]].protect = true; // conflitto: il perdente non viene sovrascritto senza quarantena
      notes.push(`Due salvataggi con lo stesso numero (${this.slots.a.meta.seq}): uso il più recente, l'altro resta conservato.`);
    }
    for (const s of SLOTS) if (this.slots[s].status === 'corrupt') notes.push(`Salvataggio ${s.toUpperCase()} danneggiato (${this.slots[s].reason}): verrà conservato in quarantena prima di essere riusato.`);
    if (ok.length) {
      const best = this.slots[ok[0]];
      this.seq = Math.max(...ok.map((s) => this.slots[s].meta.seq)); this.latest = ok[0];
      const v1 = this._v1();
      if (v1.status === 'ok' && best.meta.origin?.migratedFrom === 'v1') this._ensureArchive(v1.raw, notes); // migrazione interrotta prima dell'archivio
      return { status: 'ok', ...best.prepared, notes };
    }
    const damaged = SLOTS.some((s) => this.slots[s].status === 'corrupt');
    const v1 = this._v1();
    if (!damaged) {
      // Un archivio esiste solo dopo un v2 verificato: se ora il v2 manca, ripristinare la v1 riporterebbe dati più vecchi.
      if (this._archive().status === 'ok') return this._needsChoice(notes.concat('Il salvataggio principale manca: posso recuperare solo dati della versione precedente, più vecchi.'));
      if (v1.status === 'ok') return this._migrateFrom(v1, 'v1', notes);
      if (v1.status === 'corrupt') notes.push(`Il salvataggio della versione precedente è illeggibile (${v1.reason}): resta intatto sul dispositivo.`);
      return { status: 'new', ...this.fresh(), notes };
    }
    return this._needsChoice(notes);
  }

  _v1() { const r = this._get(KEYS.v1); return r.ok ? { ...parseV1(r.v), raw: r.v } : { status: 'corrupt', reason: 'lettura non riuscita' }; }
  _archive() {
    const r = this._get(KEYS.archive);
    if (!r.ok || r.v === null) return { status: r.ok ? 'empty' : 'corrupt' };
    try {
      const a = JSON.parse(r.v);
      if (typeof a.raw !== 'string' || a.checksum !== fnv1a(a.raw)) return { status: 'corrupt', reason: 'archivio alterato' };
      return { ...parseV1(a.raw), raw: a.raw };
    } catch { return { status: 'corrupt', reason: 'archivio illeggibile' }; }
  }
  recoveryOptions() {
    const o = [];
    if (this._v1().status === 'ok') o.push({ id: 'v1', label: 'Recupera dal salvataggio della versione precedente (più vecchio)' });
    const arc = this._archive(), v1 = this._v1();
    if (arc.status === 'ok' && arc.raw !== v1.raw) o.push({ id: 'archive', label: 'Recupera dalla copia della versione precedente' });
    for (const b of this.listBackups().filter((x) => x.status === 'ok')) o.push({ id: `backup:${b.key}`, label: `Recupera la copia di sicurezza del ${new Date(b.meta.savedAt).toLocaleString('it-IT')}` });
    o.push({ id: 'new', label: 'Inizia una nuova partita (i dati danneggiati restano conservati)' });
    o.push({ id: 'cancel', label: 'Annulla: non toccare nulla e gioca senza salvare' });
    return o;
  }
  _needsChoice(notes) { return { status: 'needsChoice', ...this.fresh(), options: this.recoveryOptions(), notes }; }

  // Scelta del giocatore dopo needsChoice / incompatible
  resolve(choice) {
    if (choice === 'cancel' || choice === 'memory') {
      if (this.mode === 'normal') this.mode = 'memory';
      return { status: 'memory', ...this.fresh(), notes: ['Nessun dato è stato modificato. I progressi di questa sessione non verranno salvati.'] };
    }
    if (choice === 'v1') return this._migrateFrom(this._v1(), 'v1', []);
    if (choice === 'archive') return this._migrateFrom(this._archive(), 'archive', []);
    if (choice === 'new') { const f = this.fresh(); const w = this._write(f); return { status: 'new', ...f, notes: w.ok ? [] : [this.describe(w)] }; }
    if (choice.startsWith('backup:')) {
      const key = choice.slice(7), d = this._dec(this._get(key).v);
      if (d.status !== 'ok') return { status: 'failed', ...this.fresh(), notes: ['La copia scelta non è leggibile.'] };
      const p = this._prepare(d.data, d.meta), w = this._write(p, { origin: { restoredFrom: key } });
      return { status: 'recovered', ...p, notes: w.ok ? [] : [this.describe(w)] };
    }
    throw new Error(`Scelta sconosciuta: ${choice}`);
  }

  _migrateFrom(src, from, notes) {
    if (src.status !== 'ok') return { status: 'failed', ...this.fresh(), notes: [...notes, 'Il salvataggio di origine non è leggibile.'] };
    const p = migrateV1(src.value, { defaults: this.defaults, contentVersion: this.contentVersion });
    const w = this._write(p, { origin: { migratedFrom: from, v1Checksum: fnv1a(src.raw) } });
    // L'archivio si scrive solo DOPO un v2 verificato: se esiste un archivio, un v2 è esistito.
    if (w.ok && from === 'v1') this._ensureArchive(src.raw, notes);
    if (!w.ok) notes.push(this.describe(w));
    return { status: 'migrated', ...p, notes };
  }
  _ensureArchive(raw, notes) {
    const cur = this._get(KEYS.archive);
    if (!cur.ok || cur.v !== null) return; // esiste già (o non leggibile): mai sovrascritto
    const v = JSON.stringify({ raw, checksum: fnv1a(raw), archivedAt: this.now() });
    try { this.st.set(KEYS.archive, v); } catch { notes.push('Copia della versione precedente non creata (spazio insufficiente): l\'originale resta intatto.'); }
  }

  // Scrittura -------------------------------------------------------------------------------------------------
  _quarantine(raw, tag) {
    const n = this.st.keys().filter((k) => k.startsWith(KEYS.quarantinePrefix)).length;
    if (n >= this.maxQuarantine) return false;
    const key = `${KEYS.quarantinePrefix}${this.now()}.${tag}`;
    try { this.st.set(key, raw ?? ''); return this.st.get(key) === (raw ?? ''); } catch { return false; }
  }
  // Uno slot può essere riscritto se: vuoto, nostro, o una versione valida già superata.
  // Danneggiato o in conflitto: prima la quarantena; se non riesce, NON si tocca.
  _freeSlot(s) {
    const i = this.slots[s];
    if (i.status === 'empty' || i.mine) return true;
    if (i.status === 'ok' && !i.protect) return true;
    if (i.status === 'future') return false;
    if (i.unreadable) return false;
    if (!this._quarantine(i.raw, s)) return false;
    this.slots[s] = { status: 'empty' };
    return true;
  }

  // Esito: { ok: true, slot, seq, timing } oppure { ok: false, error: 'memory'|'readonly'|'blocked'|'quota'|'write'|'ambiguous', persisted }
  _write(payload, { origin = null, kind = 'save', op = 'autosave' } = {}) {
    if (this.mode !== 'normal') return { ok: false, error: this.mode, persisted: false };
    if (this._blocked()) return { ok: false, error: 'pending', persisted: false, tx: this.pending.tx };
    const slot = this.latest === 'a' ? 'b' : 'a';
    if (!this._freeSlot(slot)) return { ok: false, error: 'blocked', persisted: false };
    const seq = this.seq + 1, tx = `${this.session}.${++this.txCounter}`;
    const t0 = clock(); const payloadStr = JSON.stringify(payload);
    const t1 = clock(); const str = encode({ seq, savedAt: this.now(), app: this.app, kind, schemas: this.schemas(), contentVersion: this.contentVersion, origin, tx }, payloadStr);
    const t2 = clock();
    try { this.st.set(KEYS.slot(slot), str); }
    catch (e) {
      // dopo un errore lo slot è considerato nostro: il suo contenuto precedente era già sacrificabile (verificato da _freeSlot)
      this.slots[slot] = { status: 'unknown', mine: true };
      return { ok: false, error: isQuota(e) ? 'quota' : 'write', persisted: false };
    }
    const t3 = clock(); const back = this._get(KEYS.slot(slot)); const t4 = clock();
    const timing = { serialize: r3(t1 - t0), checksum: r3(t2 - t1), write: r3(t3 - t2), verify: r3(t4 - t3), bytes: str.length };
    this.timings.push(timing); if (this.timings.length > 50) this.timings.shift();
    if (back.ok && back.v === str) {
      this.seq = seq; this.latest = slot; this.slots[slot] = { status: 'ok', mine: true, meta: { seq } };
      return { ok: true, slot, seq, tx, timing };
    }
    // Caso ambiguo: scritto ma rilettura diversa. Se quel che c'è è un salvataggio valido con il nostro seq
    // e i nostri dati, la scrittura È avvenuta; altrimenti non la consideriamo avvenuta.
    this.slots[slot] = { status: 'unknown', mine: true };
    const d = back.ok ? this._dec(back.v) : null;
    if (d?.status === 'ok' && d.meta.tx === tx && d.payload === payloadStr) {
      this.seq = seq; this.latest = slot; this.slots[slot] = { status: 'ok', mine: true, meta: { seq } };
      return { ok: true, slot, seq, tx, timing, note: 'rilettura diversa ma contenuto identico' };
    }
    // set() riuscito ma esito non verificabile: la scrittura PUÒ essere avvenuta. Da qui ogni scrittura è bloccata
    // finché reconcile() non stabilisce cosa caricherebbe un riavvio.
    this.pending = { slot, seq, tx, payloadStr, op, misses: back.ok ? 1 : 0 };
    return { ok: false, error: 'ambiguous', persisted: 'unknown', tx };
  }

  // Riconciliazione deterministica (non scrive nulla). "Persistito" = ciò che un riavvio caricherebbe da quello slot.
  //  · lettura impossibile → 'unknown' (tutto resta bloccato)
  //  · lo slot contiene la NOSTRA scrittura (stesso tx e stesso payload) → 'persisted'
  //  · lo slot contiene altro: un documento valido diverso → 'clear' subito; vuoto o illeggibile → 'clear' solo dopo
  //    due letture riuscite consecutive (la prima può essere la rilettura stessa), altrimenti 'unknown'.
  // Una transazione persistita resta in sospeso finché il chiamante non la adotta (ackPending): fino ad allora nessuna
  // scrittura può sovrascriverla con uno stato in memoria che non la contiene.
  reconcile() {
    const p = this.pending;
    if (!p) return { state: 'clear' };
    const info = { tx: p.tx, op: p.op };
    if (p.outcome === 'persisted') return { state: 'persisted', ...info };
    const r = this._get(KEYS.slot(p.slot));
    if (!r.ok) { p.misses = 0; return { state: 'unknown', ...info }; }
    const d = this._dec(r.v);
    if (d.status === 'ok' && d.meta.tx === p.tx && d.payload === p.payloadStr) {
      this.seq = Math.max(this.seq, p.seq); this.latest = p.slot; this.slots[p.slot] = { status: 'ok', mine: true, meta: { seq: p.seq } };
      this.status = 'ok'; this.lastError = null;
      if (p.op === 'transaction') p.outcome = 'persisted'; else this.pending = null;
      return { state: 'persisted', ...info };
    }
    const foreign = d.status === 'ok' || d.status === 'future';
    if (!foreign && ++p.misses < 2) return { state: 'unknown', ...info };
    // non persistita: lo slot torna nostro (era già stato liberato da _freeSlot), salvo un documento estraneo valido
    // (una nostra versione più vecchia resta sovrascrivibile; un documento con seq ≥ del nostro va protetto)
    const newer = foreign && !(d.status === 'ok' && d.meta.seq < p.seq);
    this.slots[p.slot] = foreign ? { ...this._readSlot(p.slot), ...(newer ? { protect: true } : {}) } : { status: 'unknown', mine: true };
    this.pending = null;
    return { state: 'clear', ...info };
  }
  ackPending(tx) { if (this.pending?.tx === tx && this.pending.outcome === 'persisted') { this.pending = null; return true; } return false; }
  _blocked() { if (!this.pending) return false; this.reconcile(); return !!this.pending; }

  // Autosalvataggio: un fallimento NON cambia nulla in memoria; si riprova al prossimo salvataggio.
  save(payload) {
    const r = this._write(payload, { op: 'autosave' });
    this.status = r.ok ? 'ok' : 'unsaved'; this.lastError = r.ok ? null : r.error;
    return { ...r, kind: 'autosave' };
  }
  // Transazione narrativa: il chiamante adotta il nuovo stato SOLO se ok === true.
  commit(payload) { const r = this._write(payload, { op: 'transaction' }); if (!r.ok) { this.status = 'unsaved'; this.lastError = r.error; } else { this.status = 'ok'; this.lastError = null; } return { ...r, kind: 'transaction' }; }

  describe(r) {
    return ({
      memory: 'Archivio non disponibile: i progressi non vengono salvati.',
      readonly: 'Salvataggio di una versione più recente: aggiorna l\'app. Nulla viene salvato.',
      blocked: 'Un salvataggio danneggiato non può essere messo da parte (spazio insufficiente o copie danneggiate già al massimo): non lo sovrascrivo. Libera spazio da Opzioni.',
      quota: 'Spazio insufficiente sul dispositivo: i progressi recenti non sono salvati. Riprovo automaticamente.',
      write: 'Scrittura del salvataggio non riuscita: riprovo automaticamente.',
      ambiguous: 'Verifica del salvataggio non riuscita: riprovo automaticamente.',
      pending: 'Verifica di un salvataggio precedente in corso: nessuna nuova scrittura finché non è chiarita. Riprovo automaticamente.',
      full: `Hai già ${this.maxBackups} copie di sicurezza: eliminane una da Opzioni prima di continuare.`,
      backup: 'Impossibile creare la copia di sicurezza (spazio insufficiente?): operazione annullata, nulla è stato modificato.',
      damaged: 'La copia scelta non è leggibile: nulla è stato modificato.',
    })[r.error] || `Errore: ${r.error}`;
  }

  // Copie di sicurezza ------------------------------------------------------------------------------------------
  listBackups() {
    return this.st ? this.st.keys().filter((k) => k.startsWith(KEYS.backupPrefix)).sort().map((key) => {
      const d = this._dec(this._get(key).v);
      if (d.status !== 'ok') return { key, status: d.status, reason: d.reason };
      const g = d.data.game;
      return { key, status: 'ok', meta: d.meta, summary: { name: g.name, level: g.level, completed: (g.completed || []).length, reason: d.meta.origin?.reason || '' } };
    }) : [];
  }
  quarantineKeys() { return this.st ? this.st.keys().filter((k) => k.startsWith(KEYS.quarantinePrefix)) : []; }

  _writeBackup(payload, reason) {
    const used = new Set(this.st.keys()), base = `${KEYS.backupPrefix}${this.now()}`;
    let key = base;
    for (let i = 1; used.has(key); i++) key = `${base}-${i}`;
    const str = encode({ seq: Math.max(1, this.seq), savedAt: this.now(), app: this.app, kind: 'backup', schemas: this.schemas(), contentVersion: this.contentVersion, origin: { reason } }, JSON.stringify(payload));
    try { this.st.set(key, str); } catch { return { ok: false, error: 'backup' }; }
    if (this._get(key).v !== str) { try { this.st.remove(key); } catch { /* è nostra e illeggibile */ } return { ok: false, error: 'backup' }; }
    return { ok: true, key };
  }

  // Nuova partita: prima una copia VERIFICATA dello stato corrente, poi la partita nuova. Se la copia non riesce, si annulla.
  reset(current) {
    if (this.mode !== 'normal') return { ok: false, error: this.mode };
    if (this._blocked()) return { ok: false, error: 'pending' };
    if (this.listBackups().length >= this.maxBackups) return { ok: false, error: 'full' };
    const b = this._writeBackup(current, 'nuova partita');
    if (!b.ok) return b;
    const f = this.fresh(), w = this._write(f);
    if (!w.ok) return { ok: false, error: w.error, backupKey: b.key, note: 'La copia di sicurezza è stata creata; la partita attuale resta invariata.' };
    return { ok: true, backupKey: b.key, ...f };
  }

  // Ripristino: lo stato corrente viene prima conservato in una nuova copia verificata. Se le copie superano il limite,
  // la copia ripristinata viene SPOSTATA (eliminata solo dopo aver verificato che il suo contenuto è nei salvataggi principali).
  restore(key, current) {
    if (this.mode !== 'normal') return { ok: false, error: this.mode };
    if (this._blocked()) return { ok: false, error: 'pending' };
    const d = this._dec(this._get(key).v);
    if (d.status !== 'ok') return { ok: false, error: 'damaged' };
    let p; try { p = this._prepare(d.data, d.meta); } catch { return { ok: false, error: 'damaged' }; }
    const b = this._writeBackup(current, 'prima del ripristino');
    if (!b.ok) return b;
    const w = this._write(p, { origin: { restoredFrom: key } });
    if (!w.ok) return { ok: false, error: w.error, backupKey: b.key, note: 'Lo stato attuale è stato copiato; il ripristino non è avvenuto.' };
    let moved = false;
    if (this.listBackups().length > this.maxBackups) { try { this.st.remove(key); moved = true; } catch { /* resta una copia in più */ } }
    return { ok: true, backupKey: b.key, moved, ...p };
  }

  // Eliminazioni SOLO su richiesta esplicita del giocatore (con conferma nell'interfaccia)
  deleteBackup(key) { if (!key.startsWith(KEYS.backupPrefix)) throw new Error('Chiave non consentita'); this.st.remove(key); }
  deleteQuarantine() { for (const k of this.quarantineKeys()) this.st.remove(k); }
}
