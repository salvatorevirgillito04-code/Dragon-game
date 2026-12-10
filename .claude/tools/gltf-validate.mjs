#!/usr/bin/env node
// Valida file .glb/.gltf con il Khronos glTF Validator (sola lettura).
// Uso: node .claude/tools/gltf-validate.mjs <file|cartella> [...]  → riepilogo per file, exit 1 se ci sono errori.
import { readFileSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import validator from 'gltf-validator';

const files = [];
const walk = (p) => {
  if (statSync(p).isDirectory()) for (const f of readdirSync(p)) walk(path.join(p, f));
  else if (/\.(glb|gltf)$/i.test(p)) files.push(p);
};
for (const a of process.argv.slice(2)) walk(a);
if (!files.length) { console.error('Nessun file .glb/.gltf trovato'); process.exit(2); }

let bad = 0;
for (const f of files) {
  const dir = path.dirname(f);
  const r = await validator.validateBytes(new Uint8Array(readFileSync(f)), {
    uri: path.basename(f),
    maxIssues: 50,
    externalResourceFunction: (uri) => Promise.resolve(new Uint8Array(readFileSync(path.join(dir, decodeURIComponent(uri))))),
  });
  const { numErrors: e, numWarnings: w, numInfos: i } = r.issues;
  const info = r.info || {};
  const mb = (statSync(f).size / 1048576).toFixed(2);
  console.log(`${e ? 'ERRORI' : 'OK    '} ${f}  ${mb} MB  err ${e} avv ${w} info ${i}  tri ${info.totalTriangleCount ?? '?'}  tex ${info.imageCount ?? info.resources?.filter((x) => x.pointer?.startsWith('/images')).length ?? '?'}  anim ${info.animationCount ?? 0}`);
  for (const m of r.issues.messages.filter((x) => x.severity <= 1).slice(0, 8)) console.log(`   [${m.severity ? 'avv' : 'err'}] ${m.code} ${m.pointer || ''} ${m.message}`);
  if (e) bad++;
}
process.exit(bad ? 1 : 0);
