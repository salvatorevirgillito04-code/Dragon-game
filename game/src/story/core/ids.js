// Identificatori stabili: missioni, passi, nodi di dialogo, effetti. Mai indici di array.
export const ID_RE = /^[a-z0-9][a-z0-9._-]*$/i;
export const isId = (s) => typeof s === 'string' && s.length <= 64 && ID_RE.test(s);

// Chiavi del ledger. Le ricompense sono globali (mai ripetibili, nemmeno in una futura
// ripetizione della campagna); gli effetti incrementali valgono una volta per "run".
export const rewardKey = (scope, effectId) => `R|${scope}#${effectId}`;
export const incrementKey = (runId, scope, effectId) => `I|${runId}|${scope}#${effectId}`;
export const missionScope = (missionId, stepId) => stepId ? `mission:${missionId}/${stepId}` : `mission:${missionId}`;
export const dialogueScope = (dialogueId, nodeId) => `dialogue:${dialogueId}/${nodeId}`;
