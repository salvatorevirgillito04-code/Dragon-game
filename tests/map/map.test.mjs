// Riferimento di collaudo della mappa (revisione della mappa narrativa). Uso: node --test tests/map/
// Due gruppi DISTINTI:
//  A. "istantanea" — la mappa attuale coincide con baseline.json. Fallisce APPOSTA quando la mappa cambia:
//     si rigenera (node tests/map/measure.mjs --write) solo dopo l'approvazione della nuova mappa.
//  B. "vincoli futuri" — ciò che deve restare vero anche con la mappa nuova (ID, ordine, ricompense, indici,
//     salvataggi, validatore). I difetti attuali (faro in acqua, partenza in volo, nessun guado) sono solo
//     documentati in baseline.json → difetti_attuali e NON sono requisiti da conservare.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { measure } from './measure.mjs';
import { MAIN_QUESTS, SIDE_QUESTS } from '../../game/src/data/quests.js';
import { EGGS, TOWERS, FLOATING_ISLANDS } from '../../game/src/data/layout.js';
import { CITY_BUILDINGS } from '../../game/src/data/progression.js';
import { region } from '../../game/src/terrain.js';
import { mgr, withV1, payloadOf, V1_VET, V1_MID, V1_OLD } from '../save/helpers.mjs';

const BASE = JSON.parse(readFileSync(new URL('./baseline.json', import.meta.url), 'utf8'));
const M = await measure();

// ---------------------------------------------------------------- A. istantanea della mappa attuale
test('A1 istantanea: mondo, aree, quote, punti, tratte e percorsi uguali al riferimento', () => {
  for (const k of ['risoluzione', 'mondo', 'aree', 'quote_terra', 'velocita_dichiarate', 'punti', 'tratte', 'percorsi'])
    assert.deepEqual(M[k], BASE[k], `sezione ${k} cambiata: se la mappa è stata modificata di proposito, rigenerare dopo approvazione`);
});
test('A2 istantanea: attraversamenti a piedi (geometria e navigazione) e partenza/risveglio da sorgente', () => {
  assert.deepEqual(M.attraversamenti, BASE.attraversamenti);
  assert.deepEqual(M.partenza_risveglio_sorgente, BASE.partenza_risveglio_sorgente);
});
test('A3 istantanea: difetti attuali registrati (documentazione, non requisiti)', () => {
  assert.deepEqual(M.difetti_attuali, BASE.difetti_attuali);
});
test('A4 istantanea: coordinate degli oggetti a indice', () => {
  assert.deepEqual(M.oggetti_a_indice, BASE.oggetti_a_indice);
});

// ---------------------------------------------------------------- B. vincoli per la mappa futura
const NINE = ['m1.1', 'm1.2', 'm1.3', 'm2.1', 's.corsa1', 's.corsa2', 's.corsa3', 's.uova', 's.torri'];
test('B1 vincolo: le nove missioni giocabili restano, nello stesso ordine, con le stesse ricompense e lo stesso tipo di passi', () => {
  const now = [...MAIN_QUESTS, ...SIDE_QUESTS].filter((q) => q.steps);
  assert.deepEqual(now.map((q) => q.id), NINE);
  for (const b of BASE.missioni_giocabili) {
    const q = now.find((x) => x.id === b.id);
    assert.deepEqual([q.xp, q.coins, q.dragonXp], [b.xp, b.monete, b.pe_drago], `ricompense di ${b.id}`);
    assert.deepEqual(q.steps.map((s) => s.type), b.passi.map((p) => p.split(':')[0]), `tipi di passo di ${b.id}`);
  }
});
test('B2 vincolo: ID e ordine di tutte le missioni (36 principali, 60 secondarie) invariati', () => {
  assert.deepEqual(MAIN_QUESTS.map((q) => q.id), BASE.oggetti_a_indice.missioni_principali);
  assert.deepEqual(SIDE_QUESTS.map((q) => q.id), BASE.oggetti_a_indice.secondarie);
});
test('B3 vincolo: oggetti salvati per indice — stesso numero e stesso ordine (le coordinate possono cambiare)', () => {
  assert.equal(EGGS.length, BASE.oggetti_a_indice.uova.length);
  assert.equal(TOWERS.length, BASE.oggetti_a_indice.torri.length);
  assert.equal(FLOATING_ISLANDS.length, BASE.oggetti_a_indice.isole.length);
  assert.equal(FLOATING_ISLANDS[0].name, 'Rocca Sospesa');
  assert.deepEqual(CITY_BUILDINGS.map((b) => b.id), BASE.oggetti_a_indice.edifici.map((b) => b.id));
});
test('B4 vincolo: i nomi delle regioni (salvati nei progressi) restano gli stessi', () => {
  const seen = new Set(); for (let x = -3950; x < 4000; x += 100) for (let z = -3950; z < 4000; z += 100) seen.add(region(x, z));
  assert.deepEqual([...seen].sort(), BASE.oggetti_a_indice.regioni);
});
test('B5 vincolo: il validatore dei dati passa (exit 0, "OK: nessun errore")', () => {
  assert.equal(M.validatore.exit, 0);
  assert.ok(M.validatore.righe.includes('OK: nessun errore'));
});
test('B6 vincolo: salvataggi di prova v1/v2 (fixture sintetiche di tests/save) — indici validi e progressi intatti dopo la migrazione', () => {
  for (const raw of [V1_VET, V1_MID, V1_OLD]) {
    const src = JSON.parse(raw), m = mgr(withV1(raw)), b = m.load();
    assert.equal(b.status, 'migrated');
    const g = payloadOf(m, m.latest).game; // documento v2 scritto
    for (const i of g.eggs) assert.ok(Number.isInteger(i) && i >= 0 && i < EGGS.length, `uovo ${i}`);
    for (const i of g.towers) assert.ok(Number.isInteger(i) && i >= 0 && i < TOWERS.length, `torre ${i}`);
    assert.deepEqual(g.eggs, src.eggs ?? []); assert.deepEqual(g.towers, src.towers ?? []);
    assert.equal(g.coins, src.coins); assert.equal(g.level, src.level);
    const again = mgr(m.st).load(); // riavvio: v2 riletto uguale
    assert.deepEqual(again.game.eggs, g.eggs);
  }
});
