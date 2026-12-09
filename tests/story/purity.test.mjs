// Il nucleo narrativo non deve dipendere da grafica o gameplay.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '../../game/src/story');
const files = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(path.join(d, e.name)) : e.name.endsWith('.js') ? [path.join(d, e.name)] : []));
const imports = (f) => [...fs.readFileSync(f, 'utf8').matchAll(/^\s*(?:import|export)\s[^'"]*?from\s+['"]([^'"]+)['"]/gm)].map((m) => m[1]);

test('core e port importano solo moduli del nucleo', () => {
  for (const f of [...files(path.join(ROOT, 'core')), path.join(ROOT, 'port.js')])
    for (const i of imports(f)) assert.ok(i.startsWith('./') && !i.includes('..'), `${path.relative(ROOT, f)} importa ${i}`);
});

test('nessun file della storia importa three o moduli di gioco', () => {
  const ok = (abs) => abs.startsWith(ROOT + path.sep) || abs.startsWith(path.resolve(ROOT, '../data') + path.sep);
  for (const f of files(ROOT)) for (const i of imports(f)) {
    assert.notEqual(i, 'three', `${f} importa three`);
    assert.ok(ok(path.resolve(path.dirname(f), i)), `${path.relative(ROOT, f)} importa ${i} (fuori da story/ e data/)`);
  }
});

test('F1.5: il gioco raggiunge il director solo tramite l\'adattatore delle missioni (questsys → questcore)', () => {
  const src = path.resolve(ROOT, '..'), seen = new Map(), stack = [[path.join(src, 'main.js'), null]];
  while (stack.length) {
    const [f, from] = stack.pop(); if (seen.has(f)) continue; seen.set(f, from);
    for (const i of imports(f)) if (i.startsWith('.')) stack.push([path.resolve(path.dirname(f), i), f]);
  }
  const dir = [...seen.keys()].find((f) => /story[\\/]core[\\/]director\.js$/.test(f));
  assert.ok(dir, 'il director è collegato');
  const importers = [...seen.keys()].filter((f) => imports(f).some((i) => i.startsWith('.') && path.resolve(path.dirname(f), i) === dir));
  assert.deepEqual(importers.map((f) => path.relative(src, f)).filter((f) => !f.startsWith('story')), ['questcore.js']);
  // F1.6: anche story/index.js (che riesporta il director) conta: fuori da story/ solo l'adattatore e il laboratorio di prova
  const idx = path.join(src, 'story', 'index.js');
  const viaIndex = [...seen.keys()].filter((f) => imports(f).some((i) => i.startsWith('.') && path.resolve(path.dirname(f), i) === idx));
  assert.deepEqual(viaIndex.map((f) => path.relative(src, f)).filter((f) => !f.startsWith('story')).sort(), ['devlab/lab.js', 'questcore.js']);
  assert.ok(seen.has(path.join(src, 'save', 'saveManager.js')), 'il grafo degli import è stato percorso');
});
