#!/usr/bin/env node
// Evidenze sullo stato del progetto senza eseguire comandi git (nessun aggiornamento dei metadati).
// Uso: node .claude/tools/evidence.mjs [file...]  → ramo, HEAD, SHA-256 e byte dei file indicati.
// Con --manifest <manifest.json> confronta i file elencati (campo "file"/"files", con path/percorso e sha256).
import { readFileSync, existsSync, statSync } from 'node:fs';
import { createHash } from 'node:crypto';
import path from 'node:path';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..', '..');
const git = path.join(root, '.git');
const head = readFileSync(path.join(git, 'HEAD'), 'utf8').trim();
const branch = head.startsWith('ref: ') ? head.slice(5).replace('refs/heads/', '') : '(detached)';
let sha = head.startsWith('ref: ') ? null : head;
if (!sha) {
  const ref = path.join(git, head.slice(5));
  if (existsSync(ref)) sha = readFileSync(ref, 'utf8').trim();
  else {
    const packed = existsSync(path.join(git, 'packed-refs')) ? readFileSync(path.join(git, 'packed-refs'), 'utf8') : '';
    sha = (packed.split('\n').find((l) => l.endsWith(' ' + head.slice(5))) || '').split(' ')[0] || '?';
  }
}
console.log(`ramo   ${branch}\nHEAD   ${sha}`);

const hash = (f) => createHash('sha256').update(readFileSync(f)).digest('hex');
const args = process.argv.slice(2);
const mi = args.indexOf('--manifest');
if (mi >= 0) {
  const m = JSON.parse(readFileSync(args[mi + 1], 'utf8'));
  let bad = 0;
  for (const e of m.file || m.files || []) {
    const p = path.join(root, e.percorso || e.path);
    const ok = existsSync(p) && hash(p) === e.sha256;
    if (!ok) bad++;
    console.log(`${ok ? 'uguale ' : 'DIVERSO'} ${e.percorso || e.path}`);
  }
  process.exit(bad ? 1 : 0);
}
for (const a of args) {
  const p = path.resolve(a);
  if (!existsSync(p)) { console.log(`MANCA   ${a}`); continue; }
  console.log(`${hash(p)}  ${statSync(p).size} B  ${a}`);
}
