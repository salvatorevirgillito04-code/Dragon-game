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

test('il gioco non raggiunge il director né l\'indice del nucleo (director non attivo)', () => {
  const src = path.resolve(ROOT, '..'), seen = new Set(), stack = [path.join(src, 'main.js')];
  while (stack.length) {
    const f = stack.pop(); if (seen.has(f)) continue; seen.add(f);
    for (const i of imports(f)) if (i.startsWith('.')) stack.push(path.resolve(path.dirname(f), i));
  }
  const bad = [...seen].filter((f) => /story[\\/](index|core[\\/]director)\.js$/.test(f));
  assert.deepEqual(bad, []);
  assert.ok(seen.has(path.join(src, 'save', 'saveManager.js')), 'il grafo degli import è stato percorso');
});
