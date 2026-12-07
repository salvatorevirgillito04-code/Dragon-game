// Involucro: checksum su metadati e payload, validazione dei campi, formati futuri distinti dai danni.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { encode, decode, fnv1a, FMT, MAX_PAYLOAD } from '../../game/src/save/envelope.js';

const S = { gameSchema: 2, storySchema: 1 };
const meta = (o = {}) => ({ seq: 3, savedAt: 1000, app: 't', schemas: { game: 2, story: 1 }, contentVersion: '0.1.0', ...o });
const payload = JSON.stringify({ game: { a: 1 }, story: { schema: 1 } });
const env = (o) => encode(meta(o), payload);
const edit = (str, fn) => { const o = JSON.parse(str); fn(o); return JSON.stringify(o); };

test('codifica e decodifica', () => {
  const d = decode(env(), S);
  assert.equal(d.status, 'ok'); assert.equal(d.meta.seq, 3); assert.deepEqual(d.data.game, { a: 1 });
});
test('FNV-1a: valori di riferimento', () => { assert.equal(fnv1a(''), '811c9dc5'); assert.equal(fnv1a('a'), 'e40c292c'); });
test('vuoto ≠ danneggiato ≠ futuro', () => {
  assert.equal(decode(null, S).status, 'empty');
  assert.equal(decode('{rotto', S).status, 'corrupt');
  assert.equal(decode(env().slice(0, 50), S).status, 'corrupt', 'scrittura troncata');
  assert.equal(decode(edit(env(), (o) => { o.fmt = FMT + 1; }), S).status, 'future');
  const fut = decode(encode(meta({ schemas: { game: 3, story: 1 } }), payload), S);
  assert.equal(fut.status, 'future', 'schema di gioco più recente');
  assert.equal(decode(encode(meta({ schemas: { game: 2, story: 5 } }), payload), S).status, 'future');
});
test('metadati alterati con payload integro → danneggiato', () => {
  for (const f of [(o) => { o.meta.seq = 99; }, (o) => { o.meta.savedAt = 1; }, (o) => { o.meta.schemas.game = 1; }, (o) => { o.meta.contentVersion = 'x'; }, (o) => { o.meta.kind = 'backup'; }])
    assert.equal(decode(edit(env(), f), S).reason, 'checksum non corrispondente');
});
test('payload alterato o bit cambiato → danneggiato', () => {
  assert.equal(decode(edit(env(), (o) => { o.payload = o.payload.replace('1', '2'); }), S).status, 'corrupt');
  const s = env(), i = s.indexOf('"a\\":1') + 5;
  assert.equal(decode(s.slice(0, i) + '7' + s.slice(i + 1), S).status, 'corrupt');
});
test('tipi, seq, dimensioni, schema narrativo incoerente', () => {
  for (const m of [{ seq: 0 }, { seq: 1.5 }, { seq: '3' }, { savedAt: -1 }, { app: 5 }, { kind: 'altro' }, { schemas: { game: 0, story: 1 } }, { contentVersion: 7 }])
    assert.equal(decode(env(m), S).status, 'corrupt', JSON.stringify(m));
  const big = JSON.stringify({ game: { x: 'y'.repeat(MAX_PAYLOAD) }, story: { schema: 1 } });
  assert.equal(decode(encode(meta(), big), S).status, 'corrupt');
  assert.equal(decode(encode(meta(), JSON.stringify({ game: {}, story: { schema: 2 } })), S).reason, 'schema narrativo incoerente');
  assert.equal(decode(encode(meta(), JSON.stringify({ game: [] , story: { schema: 1 } })), S).status, 'corrupt');
  assert.equal(decode(edit(env(), (o) => { o.format = 'altro'; }), S).status, 'corrupt');
});
