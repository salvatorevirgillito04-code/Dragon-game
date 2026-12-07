import { SaveManager } from '../../game/src/save/saveManager.js';
import { memoryStorage, KEYS } from '../../game/src/save/storage.js';
import { newState } from '../../game/src/state.js';

export { KEYS, memoryStorage, newState };
let clock = 1_700_000_000_000;
export const tick = () => (clock += 1000);
export const mgr = (storage, o = {}) => new SaveManager({ storage, defaults: newState, contentVersion: '0.1.0', app: 'test', now: tick, ...o });

// Salvataggi v1 di prova (stesso formato prodotto dal gioco 0.8.2)
export const v1 = (over = {}) => JSON.stringify({ ...newState(), ...over });
export const V1_NEW = v1();
export const V1_MID = v1({ level: 4, xp: 120, coins: 777, completed: ['s.corsa1'], active: 'm1.1', materials: { legno: 90, ferro: 40, cristalli: 5 } });
export const V1_VET = v1({ level: 10, xp: 742, coins: 1923, completed: ['m1.1', 'm1.2', 'm1.3', 'm2.1', 's.corsa1', 's.corsa2', 's.corsa3', 's.torri', 's.uova'], active: null,
  eggs: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9], towers: [0, 1, 2, 3, 4], dragon: { species: 'scagliamare', level: 4, xp: 10, unlocked: ['ombravento', 'scagliamare'], upgrades: { ali: 2, polmoni: 1, fiamma: 0 } }, pos: [10, 200, -30] });
// v1 di una versione più vecchia: mancano campi aggiunti dopo
export const V1_OLD = (() => { const s = { ...newState(), coins: 300, completed: ['m1.1', 'm1.1', 'zz.sconosciuta'] }; delete s.regions; delete s.towers; delete s.stats; return JSON.stringify(s); })();

export const withV1 = (raw, o) => memoryStorage({ data: { [KEYS.v1]: raw }, ...o });
export const payloadOf = (m, slot) => JSON.parse(JSON.parse(m.st.get(KEYS.slot(slot))).payload);
