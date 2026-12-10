#!/usr/bin/env node
// Controllo dell'infrastruttura AI di Vaelmar (sola lettura): agenti, skill, piano, decisioni, dipendenze degli strumenti.
// Uso: node .claude/tools/infra-check.mjs  → exit 1 se qualcosa manca.
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const C = path.join(root, '.claude');
let bad = 0;
const fail = (m) => { bad++; console.log('ERRORE ' + m); };
const read = (f) => (existsSync(f) ? readFileSync(f, 'utf8').replace(/\r\n/g, '\n') : (fail(`manca ${path.relative(root, f)}`), ''));
const front = (f) => {
  const m = read(f).match(/^---\n([\s\S]*?)\n---/);
  return m ? Object.fromEntries(m[1].split('\n').map((l) => [l.split(':')[0].trim(), l.slice(l.indexOf(':') + 1).trim().replace(/^"(.*)"$/, '$1')])) : null;
};

const agents = readdirSync(path.join(C, 'agents')).filter((f) => f.endsWith('.md'));
for (const f of agents) {
  const h = front(path.join(C, 'agents', f));
  if (!h || h.name !== f.replace(/\.md$/, '') || !h.description || !h.tools) fail(`agente ${f}: intestazione incompleta`);
  else if (!read(path.join(C, 'agents', f)).includes('VAELMAR_REGOLE.md')) fail(`agente ${f}: non rimanda alle regole`);
}
const skills = readdirSync(path.join(C, 'skills')).filter((d) => existsSync(path.join(C, 'skills', d, 'SKILL.md')));
for (const d of skills) {
  const h = front(path.join(C, 'skills', d, 'SKILL.md'));
  if (!h || h.name !== d || !h.description) fail(`skill ${d}: intestazione incompleta`);
}
console.log(`agenti ${agents.length}, skill ${skills.length}`);

const plan = path.join(C, 'PIANO_P1-P13.md');
{
  const t = read(plan);
  for (let i = 1; i <= 13; i++) if (!new RegExp(`^\\| P${i} \\|`, 'm').test(t)) fail(`piano: fase P${i} assente`);
  const names = new Set(agents.map((f) => f.replace(/\.md$/, '')));
  const used = new Set([...t.matchAll(/\b([a-z0-9]+(?:-[a-z0-9]+)+)\b/g)].map((m) => m[1]));
  for (const n of used) if (/-(engineer|designer|director|artist|reviewer)$/.test(n) && !names.has(n)) fail(`piano: agente inesistente ${n}`);
  for (const n of used) if (n.startsWith('vaelmar-') && !skills.includes(n)) fail(`piano: skill inesistente ${n}`);
}

const ids = [...Array.from({ length: 12 }, (_, i) => `M1.${i + 1}`), ...Array.from({ length: 8 }, (_, i) => `M2.${i + 1}`),
  ...[1, 2, 3, 4, 5].map((i) => `M2-T${i}`), ...[1, 2, 3, 4, 5].map((i) => `M2-R${i}`), ...[1, 2, 3].map((i) => `M2-F${i}`),
  'M2-D1', 'M2-D2', ...Array.from({ length: 10 }, (_, i) => `M2-S${i + 1}`)];
const rules = read(path.join(C, 'VAELMAR_REGOLE.md'));
if (!rules.includes('45 decisioni')) fail('regole: conteggio decisioni non aggiornato');
// registro: ogni decisione ha una riga "| ID | opzione | contenuto | fonte |"
const reg = read(path.join(C, 'DECISIONI.md'));
const rows = new Map([...reg.matchAll(/^\| (M[\w.-]+) \| ([^|]*) \| ([^|]*) \| ([^|]*) \|$/gm)].map((m) => [m[1], { opt: m[2].trim(), txt: m[3].trim(), src: m[4].trim() }]));
const absent = ids.filter((id) => !rows.has(id));
if (absent.length) fail(`registro: decisioni senza riga ${absent.join(' ')}`);
const unknown = ids.filter((id) => rows.get(id)?.src === '—');
const noOpt = ids.filter((id) => rows.get(id)?.opt === '?');
const fromUser = ids.filter((id) => rows.get(id)?.src === 'U');
console.log(`registro: ${ids.length - absent.length}/45 righe; testo dell'utente ${fromUser.length}, ricavate da file ${ids.length - absent.length - fromUser.length - unknown.length}, contenuto mancante ${unknown.length}`);
if (unknown.length) console.log(`AVVISO contenuto mancante: ${unknown.join(' ')}`);
if (noOpt.length) console.log(`AVVISO opzione non registrata: ${noOpt.join(' ')}`);
// opzioni ufficiali: tutte C, salvo M2.1 B, M2.6 A, M2-T4 D
const OPT = { 'M2.1': 'B', 'M2.6': 'A', 'M2-T4': 'D' };
for (const id of ids) if (rows.has(id) && rows.get(id).opt !== (OPT[id] || 'C')) fail(`registro: ${id} opzione ${rows.get(id).opt}, attesa ${OPT[id] || 'C'}`);
// corrispondenza semantica: ogni decisione deve comparire nella riga della fase che la attua ('*' = criteri comuni)
const EXPECT = {
  'M1.1': ['P1', 'P2'], 'M1.2': ['P2', 'P7'], 'M1.3': ['P2'], 'M1.4': ['P2'], 'M1.5': ['P3'], 'M1.6': ['P5'], 'M1.7': ['P6'],
  'M1.8': ['P5', 'P6', 'P8'], 'M1.9': ['P8'], 'M1.10': ['P9'], 'M1.11': ['P4'], 'M1.12': ['P7', 'P13'],
  'M2.1': ['P2'], 'M2.2': ['P2'], 'M2.3': ['P8', 'P9'], 'M2.4': ['P11'], 'M2.5': ['P12'], 'M2.6': ['P2', '*'], 'M2.7': ['P13', '*'], 'M2.8': ['P13', '*'],
  'M2-T1': ['P5', 'P7'], 'M2-T2': ['P2'], 'M2-T3': ['P13'], 'M2-T4': ['*'], 'M2-T5': ['P13', '*'],
  'M2-R1': ['P9'], 'M2-R2': ['P8'], 'M2-R3': ['P2', 'P6'], 'M2-R4': ['P6', 'P7'], 'M2-R5': ['P4'],
  'M2-F1': ['P7'], 'M2-F2': ['P10'], 'M2-F3': ['P13'], 'M2-D1': ['P10'], 'M2-D2': ['P10'],
  ...Object.fromEntries(Array.from({ length: 10 }, (_, i) => [`M2-S${i + 1}`, ['P10']])),
};
const pt = read(plan);
const phaseRow = (ph) => (ph === '*' ? (pt.split('## Fasi')[0] || '') : (pt.match(new RegExp(`^\\| ${ph} \\|.*$`, 'm')) || [''])[0]);
const cites = (txt, id) => {
  if (new RegExp(`(^|[^\\w.-])${id.replace('.', '\\.')}(?![\\d])`).test(txt)) return true;
  for (const m of txt.matchAll(/(M\d(?:\.|-[A-Z]))(\d+)\s*[–-]\s*(?:M\d(?:\.|-))?[A-Z]?(\d+)/g)) if (id.startsWith(m[1]) && +id.slice(m[1].length) >= +m[2] && +id.slice(m[1].length) <= +m[3]) return true;
  return false;
};
let okMap = 0;
for (const [id, phs] of Object.entries(EXPECT)) {
  const miss = phs.filter((ph) => !cites(phaseRow(ph), id));
  if (miss.length) fail(`piano: ${id} non attuata in ${miss.join(', ')}`); else okMap++;
}
console.log(`piano: corrispondenza decisione→fase ${okMap}/45`);
for (const [i, k] of ['terreno', 'geografia', 'idrologia', 'confini', 'oggetti', 'grotta', 'introduzione', 'terrestri', 'aeree', 'multidrago', 'vegetazione', 'caricamento', 'collaudo'].entries())
  if (!new RegExp(`^\\| P${i + 1} \\|[^|]*${k}`, 'im').test(pt)) fail(`piano: P${i + 1} non corrisponde all'originale (${k})`);

if (!existsSync(path.join(C, 'tools', 'node_modules', 'gltf-validator'))) fail('gltf-validator non installato: (cd .claude/tools && npm ci)');
const mcp = JSON.parse(read(path.join(root, '.mcp.json')) || '{}').mcpServers || {};
for (const s of ['playwright', 'chrome-devtools']) if (!mcp[s]) fail(`.mcp.json: server ${s} assente`);
console.log(bad ? `${bad} problemi` : 'infrastruttura OK');
process.exit(bad ? 1 : 0);
