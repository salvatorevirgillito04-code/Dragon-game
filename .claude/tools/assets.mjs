#!/usr/bin/env node
// Ricerca e download di asset CC0 gratuiti (Poly Haven, ambientCG). Nessuna chiave, nessun costo.
// Uso:
//   node .claude/tools/assets.mjs polyhaven search <hdris|textures|models> [parola]
//   node .claude/tools/assets.mjs polyhaven files <id>              → elenca risoluzioni e formati
//   node .claude/tools/assets.mjs ambientcg search <parola> [Material|HDRI|3DModel]
//   node .claude/tools/assets.mjs download <url> <cartella> --source <polyhaven|ambientcg> --id <id>
// Il download scrive anche <cartella>/LICENZE-ASSET.json (fonte, id, url, licenza CC0, data).
// Poly Haven chiede di indicare agli utenti che gli asset vengono da Poly Haven: annotarlo nei crediti.
import { mkdirSync, writeFileSync, readFileSync, existsSync } from 'node:fs';
import path from 'node:path';

const UA = { 'User-Agent': 'VaelmarDevTools/1.0' };
const get = async (u) => { const r = await fetch(u, { headers: UA }); if (!r.ok) throw new Error(`${r.status} ${u}`); return r; };
const [src, cmd, ...a] = process.argv.slice(2);
const flag = (k) => { const i = a.indexOf(k); return i >= 0 ? a[i + 1] : undefined; };

if (src === 'polyhaven' && cmd === 'search') {
  const [type = 'textures', q = ''] = a;
  const all = await (await get(`https://api.polyhaven.com/assets?type=${type}`)).json();
  const hits = Object.entries(all).filter(([id, v]) => !q || (id + ' ' + v.name + ' ' + (v.tags || []).join(' ') + ' ' + (v.categories || []).join(' ')).toLowerCase().includes(q.toLowerCase()));
  for (const [id, v] of hits.slice(0, 25)) console.log(`${id}\t${v.name}\tmax ${v.max_resolution?.join('x') || '?'}\t${(v.tags || []).slice(0, 5).join(',')}`);
  console.log(`${hits.length} risultati (mostrati max 25) — licenza CC0`);
} else if (src === 'polyhaven' && cmd === 'files') {
  const f = await (await get(`https://api.polyhaven.com/files/${a[0]}`)).json();
  const out = [];
  const visit = (o, p) => { if (o && typeof o === 'object') { if (o.url) out.push(`${p.join('/')}\t${(o.size / 1048576).toFixed(1)} MB\t${o.url}`); else for (const [k, v] of Object.entries(o)) visit(v, [...p, k]); } };
  visit(f, []); console.log(out.filter((l) => /1k|2k|gltf|glb/i.test(l)).slice(0, 40).join('\n') || out.slice(0, 40).join('\n'));
} else if (src === 'ambientcg' && cmd === 'search') {
  const [q = '', type = 'Material'] = a;
  const j = await (await get(`https://ambientcg.com/api/v2/full_json?type=${type}&q=${encodeURIComponent(q)}&limit=25&include=downloadData`)).json();
  for (const x of j.foundAssets || []) {
    const dl = x.downloadFolders?.default?.downloadFiletypeCategories?.zip?.downloads || [];
    console.log(`${x.assetId}\t${x.displayName}\t${dl.filter((d) => /1K-JPG|2K-JPG/.test(d.attribute)).map((d) => `${d.attribute} ${d.downloadLink}`).join(' | ')}`);
  }
  console.log(`${j.numberOfResults ?? 0} risultati — licenza CC0`);
} else if (src === 'download') {
  const url = cmd, dir = a[0], source = flag('--source'), id = flag('--id');
  if (!url || !dir || !source || !id) { console.error('Servono url, cartella, --source e --id'); process.exit(2); }
  if (!/^https:\/\/(dl\.polyhaven\.org|cdn\.polyhaven\.com|ambientcg\.com)\//.test(url)) { console.error('URL non da Poly Haven o ambientCG: rifiutato'); process.exit(2); }
  mkdirSync(dir, { recursive: true });
  const u = new URL(url);
  const name = decodeURIComponent(u.searchParams.get('file') || u.pathname.split('/').pop() || `${id}.bin`).replace(/[^\w.\-]/g, '_');
  const buf = Buffer.from(await (await get(url)).arrayBuffer());
  writeFileSync(path.join(dir, name), buf);
  const lic = path.join(dir, 'LICENZE-ASSET.json');
  const list = existsSync(lic) ? JSON.parse(readFileSync(lic, 'utf8')) : [];
  list.push({ file: name, source, id, url, license: 'CC0-1.0', credit: source === 'polyhaven' ? 'Poly Haven (polyhaven.com)' : 'ambientCG (ambientcg.com)', date: new Date().toISOString().slice(0, 10), bytes: buf.length });
  writeFileSync(lic, JSON.stringify(list, null, 1));
  console.log(`scaricato ${name} (${(buf.length / 1048576).toFixed(2)} MB) → ${dir}; licenza registrata`);
} else {
  console.log(readFileSync(new URL(import.meta.url), 'utf8').split('\n').slice(1, 9).join('\n'));
  process.exit(src ? 2 : 0);
}
