// StoryState: unica fonte di verità del progresso narrativo. Solo dati JSON, nessun riferimento al gioco.
// Lo schema ha una versione propria (STORY_SCHEMA), separata dalla versione dei contenuti (contentVersion).
export const STORY_SCHEMA = 1;

export function createStoryState({ contentVersion = null, now = 0 } = {}) {
  return {
    schema: STORY_SCHEMA, contentVersion, rev: 0,
    run: { id: 1, mode: 'campaign' }, // predisposto per una futura ripetizione della campagna
    flags: {}, vars: {}, completed: [],
    active: null, // { missionId, stepId, stepState, checkpoint: { stepId, stepState } | null }
    ledger: {}, seenDialogues: [],
    meta: { createdAt: now },
  };
}

// Migrazioni dello schema: [{ from, to, migrate(state) → state }]. Vuoto alla versione 1.
export const SCHEMA_MIGRATIONS = [];

export function migrateStoryState(raw, migrations = SCHEMA_MIGRATIONS, target = STORY_SCHEMA) {
  if (!raw || typeof raw.schema !== 'number') throw new Error('Stato narrativo senza versione di schema');
  if (raw.schema > target) throw new Error(`Stato narrativo di una versione più recente (${raw.schema} > ${target}): non lo modifico`);
  let s = raw;
  while (s.schema < target) {
    const m = migrations.find((x) => x.from === s.schema);
    if (!m || m.to <= m.from) throw new Error(`Manca la migrazione dello schema da ${s.schema}`);
    s = { ...m.migrate(s), schema: m.to };
  }
  return s;
}

export function checkShape(s) {
  const e = [];
  const obj = (k) => s[k] && typeof s[k] === 'object' && !Array.isArray(s[k]);
  if (!s || typeof s !== 'object') return ['stato mancante'];
  if (typeof s.schema !== 'number') e.push('schema mancante');
  if (!obj('flags')) e.push('flags non valido');
  if (!obj('vars')) e.push('vars non valido');
  if (!obj('ledger')) e.push('ledger non valido');
  if (!Array.isArray(s.completed)) e.push('completed non valido');
  if (!Array.isArray(s.seenDialogues)) e.push('seenDialogues non valido');
  if (!s.run || typeof s.run.id !== 'number') e.push('run non valido');
  if (s.active !== null && (typeof s.active !== 'object' || typeof s.active.missionId !== 'string' || typeof s.active.stepId !== 'string')) e.push('active non valido');
  return e;
}

export const serializeStory = (s) => JSON.stringify(s);
export function deserializeStory(str, migrations = SCHEMA_MIGRATIONS) {
  const s = migrateStoryState(JSON.parse(str), migrations);
  const errs = checkShape(s);
  if (errs.length) throw new Error(`Stato narrativo non valido: ${errs.join('; ')}`);
  return s;
}
