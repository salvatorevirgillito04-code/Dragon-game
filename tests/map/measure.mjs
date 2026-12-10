// Misure deterministiche della mappa ATTUALE (riferimento per la revisione della mappa narrativa).
// Sola lettura: importa terreno, layout e missioni del gioco, non modifica nulla.
// Uso: node tests/map/measure.mjs            → stampa le misure (JSON)
//      node tests/map/measure.mjs --write    → riscrive tests/map/baseline.json (solo con approvazione)
// Tempi = STIME in linea d'aria alle velocità dichiarate nel codice (niente ostacoli, salite, accelerazioni).
import { readFileSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, '..', '..');
const SRC = path.join(REPO, 'game', 'src');
const imp = (f) => import(path.join(SRC, f));

export const GRID = 50;      // risoluzione delle aree (m); il margine si ricava confrontando con GRID_FINE
export const GRID_FINE = 25;
const r1 = (x) => Math.round(x * 10) / 10, r2 = (x) => Math.round(x * 100) / 100, r0 = Math.round;

// valori letti dai sorgenti che non si possono importare in Node (dipendono da three.js)
function fromSource() {
  const flight = readFileSync(path.join(SRC, 'flight.js'), 'utf8');
  const ground = readFileSync(path.join(SRC, 'ground.js'), 'utf8');
  const main = readFileSync(path.join(SRC, 'main.js'), 'utf8');
  const world = readFileSync(path.join(SRC, 'world.js'), 'utf8');
  const need = (re, s, what) => { const m = s.match(re); if (!m) throw new Error(`Non trovo ${what} nei sorgenti: aggiornare measure.mjs`); return m; };
  const sp = need(/this\.pos = new THREE\.Vector3\(WORLD\.village\.x \+ (-?\d+), (\d+), WORLD\.village\.z - (\d+)\)/, flight, 'la partenza in flight.js');
  const rs = need(/flight\.pos\.set\(WORLD\.village\.x \+ (-?\d+), (\d+), WORLD\.village\.z - (\d+)\)/, main, 'il risveglio in main.js');
  const sv = need(/const cruise = (\d+) \* stats\.speed, boostV = (\d+) \* stats\.speed, maxV = (\d+) \* stats\.speed/, flight, 'le velocità di volo');
  const wk = need(/const WALK = ([\d.]+), RUN = ([\d.]+)/, ground, 'le velocità a piedi');
  const bd = need(/this\.bounds = (\d+)/, flight, 'il confine di volo');
  const lh = need(/const lhX = WORLD\.village\.x - (\d+), lhZ = WORLD\.village\.z \+ (\d+)/, world, 'il faro in world.js');
  const mg = readFileSync(path.join(SRC, 'chars', 'manager.js'), 'utf8');
  const navArea = +need(/LIMITS = Object\.freeze\(\{[^}]*\barea: (\d+)/, mg, "l'area dei personaggi in chars/manager.js")[1];
  const walkRule = /h1 > WORLD\.water \+ 0\.4 && \(h1 - h0\) \/ Math\.max\(0\.01, this\.speed \* dt\) < 1\.6/.test(ground);
  return {
    spawn: { dx: +sp[1], y: +sp[2], dz: -sp[3] }, respawn: { dx: +rs[1], y: +rs[2], dz: -rs[3] },
    speeds: { walk: +wk[1], run: +wk[2], cruise: +sv[1], boost: +sv[2], max: +sv[3] },
    bounds: +bd[1], navArea, lighthouse: { dx: -lh[1], dz: +lh[2] }, walkRule,
  };
}

export async function measure({ withValidator = true } = {}) {
  const { heightAt, region, riverX, WORLD } = await imp('terrain.js');
  const L = await imp('data/layout.js');
  const Q = await imp('data/quests.js');
  const P = await imp('data/progression.js');
  const { createNav, NAV } = await imp('chars/nav.js');
  const S = fromSource();
  const H = (x, z) => heightAt(x, z), half = WORLD.size / 2;

  // --- dimensioni, aree, quote -------------------------------------------------------------------
  const areas = (step) => {
    const reg = {}, land = {}; let tot = 0, tl = 0, c = step * step / 1e6;
    for (let x = -half + step / 2; x < half; x += step) for (let z = -half + step / 2; z < half; z += step) {
      const r = region(x, z), h = H(x, z); tot++; reg[r] = (reg[r] || 0) + 1;
      if (h > WORLD.water) { tl++; land[r] = (land[r] || 0) + 1; }
    }
    const out = { totalKm2: r1(tot * c), landKm2: r1(tl * c), regions: {} };
    for (const k of Object.keys(reg).sort()) out.regions[k] = { km2: r1(reg[k] * c), landKm2: r1((land[k] || 0) * c) };
    Object.defineProperty(out, 'exact', { value: Object.fromEntries(Object.keys(reg).map((k) => [k, (land[k] || 0) * c])) });
    return out;
  };
  const coarse = areas(GRID), fine = areas(GRID_FINE);
  const margin = {};
  for (const k of Object.keys(coarse.regions)) margin[k] = r2(Math.abs(coarse.exact[k] - fine.exact[k]));
  const heights = {};
  for (let x = -half + 50; x < half; x += 100) for (let z = -half + 50; z < half; z += 100) {
    const h = H(x, z); if (h <= WORLD.water + 0.4) continue; (heights[region(x, z)] ??= []).push(h);
  }
  const quote = {};
  for (const k of Object.keys(heights).sort()) { const a = heights[k].sort((p, q) => p - q); quote[k] = { mediana: r0(a[a.length >> 1]), max: r0(a.at(-1)) }; }
  const extent = {};
  for (const [n, dx, dz] of [['N', 0, -1], ['S', 0, 1], ['E', 1, 0], ['O', -1, 0]]) { let last = 0; for (let r = 0; r <= half; r += 25) if (H(dx * r, dz * r) > WORLD.water) last = r; extent[n] = last; }

  // --- punti chiave -------------------------------------------------------------------------------
  const V = WORLD.village, rocca = L.FLOATING_ISLANDS[0];
  const pts = {
    villaggio: [V.x, V.z], faro: [V.x + S.lighthouse.dx, V.z + S.lighthouse.dz],
    partenza: [V.x + S.spawn.dx, V.z + S.spawn.dz], risveglio: [V.x + S.respawn.dx, V.z + S.respawn.dz],
    fiume_alla_latitudine_del_villaggio: [riverX(V.z), V.z], sorgente_m1_2: [L.COURSES.fiume[0][0], L.COURSES.fiume[0][2]],
    foce_fiume: [riverX(3400), 3400], rocca_sospesa: [rocca.x, rocca.z], galeone: [L.GALLEON.x, L.GALLEON.z],
    vulcano: [WORLD.volcano.x, WORLD.volcano.z],
  };
  const points = {};
  for (const [k, p] of Object.entries(pts)) points[k] = { x: r0(p[0]), z: r0(p[1]), terreno: r1(H(...p)), regione: region(...p) };
  const legs = {};
  const T = (m, v) => r1(m / v);
  for (const [a, b] of [['villaggio', 'faro'], ['villaggio', 'fiume_alla_latitudine_del_villaggio'], ['villaggio', 'sorgente_m1_2'],
    ['sorgente_m1_2', 'foce_fiume'], ['villaggio', 'rocca_sospesa'], ['sorgente_m1_2', 'rocca_sospesa'], ['villaggio', 'vulcano']]) {
    const m = Math.hypot(pts[a][0] - pts[b][0], pts[a][1] - pts[b][1]);
    legs[`${a}→${b}`] = { metri: r0(m), stima_s: { piedi: T(m, S.speeds.walk), corsa: T(m, S.speeds.run), crociera: T(m, S.speeds.cruise), scatto: T(m, S.speeds.boost) } };
  }

  // --- attraversamenti del fiume a piedi ----------------------------------------------------------
  // geometria: a quella latitudine esiste una fascia asciutta continua (terreno > acqua + 0,4 m) attraverso il fiume?
  const geoFords = [];
  for (let z = WORLD.riverStart; z <= WORLD.riverEnd; z += 10) {
    let wet = false; for (let dx = -100; dx <= 100; dx += 2) if (H(riverX(z) + dx, z) <= WORLD.water + 0.4) { wet = true; break; }
    if (!wet) geoFords.push(z);
  }
  const runs = []; for (const z of geoFords) { const l = runs.at(-1); if (l && z - l[1] === 10) l[1] = z; else runs.push([z, z]); }
  // nav di Arin: regola di ground.js (acqua e pendenza) simulata attraversando il fiume di corsa ogni 250 m
  const dt = 1 / 60, arin = [];
  for (let z = WORLD.riverStart; z <= WORLD.riverEnd; z += 250) {
    let x = riverX(z) - 250, ok = true; const xe = riverX(z) + 250, st = S.speeds.run * dt;
    while (x < xe) { const h0 = H(x, z), h1 = H(x + st, z); if (h1 > WORLD.water + 0.4 && (h1 - h0) / st < 1.6) x += st; else { ok = false; break; } }
    arin.push({ z, attraversa: ok });
  }
  // nav dei personaggi (chars/nav.js): solo dentro l'area del villaggio
  const navArea = S.navArea;
  const nav = createNav({ heightAt: H, colliders: [], area: navArea ? { x: V.x, z: V.z, r: navArea } : null });
  const riverInNav = navArea !== null && Math.hypot(riverX(V.z) - V.x, 0) <= navArea;
  const crossings = {
    geometria_guadi: runs.map(([a, b]) => ({ z_da: a, z_a: b, metri: b - a + 10, regione: region(riverX(a), a) })),
    nav_arin_regola_presente: S.walkRule,
    nav_arin: { campioni: arin.length, attraversa: arin.filter((c) => c.attraversa).map((c) => c.z) },
    nav_personaggi: { area_raggio_m: navArea, minH: NAV.minH, maxSlope: NAV.maxSlope, fiume_dentro_area: riverInNav,
      piano_villaggio_faro: !!nav.plan?.({ x: V.x, z: V.z }, { x: pts.faro[0], z: pts.faro[1] }) },
  };

  // --- partenza e risveglio (da sorgente; quelli effettivi in tests/map/runtime.cjs) -----------------
  const spawn = { partenza: { x: V.x + S.spawn.dx, y: S.spawn.y, z: V.z + S.spawn.dz, sopra_terreno: r1(S.spawn.y - H(V.x + S.spawn.dx, V.z + S.spawn.dz)) },
    risveglio: { x: V.x + S.respawn.dx, y: S.respawn.y, z: V.z + S.respawn.dz, sopra_terreno: r1(S.respawn.y - H(V.x + S.respawn.dx, V.z + S.respawn.dz)) } };

  // --- percorsi delle missioni --------------------------------------------------------------------
  const courses = {};
  for (const [k, ps] of Object.entries(L.COURSES)) {
    let len = 0, clear = Infinity;
    ps.forEach((p, i) => { if (i) len += Math.hypot(p[0] - ps[i - 1][0], p[2] - ps[i - 1][2]); clear = Math.min(clear, p[1] - Math.max(H(p[0], p[2]), WORLD.water)); });
    courses[k] = { punti: ps.length, lunghezza_m: r0(len), quota_min: r0(Math.min(...ps.map((p) => p[1]))), quota_max: r0(Math.max(...ps.map((p) => p[1]))), margine_min_sul_terreno: r1(clear) };
  }

  // --- nove missioni giocabili e oggetti a indice ------------------------------------------------------
  const all = [...Q.MAIN_QUESTS, ...Q.SIDE_QUESTS];
  const playable = all.filter((q) => q.steps).map((q) => ({ id: q.id, regione: q.region, xp: q.xp, monete: q.coins, pe_drago: q.dragonXp,
    passi: q.steps.map((s) => `${s.type}${s.points ? ':' + s.points.length : ''}${s.group ? ':' + s.group : ''}`) }));
  const indexed = {
    uova: L.EGGS.map((p) => p.map(r0)), torri: L.TOWERS.map((p) => p.map(r0)),
    isole: L.FLOATING_ISLANDS.map((i) => ({ nome: i.name || null, x: i.x, y: i.y, z: i.z, r: i.r })),
    edifici: P.CITY_BUILDINGS.map((b) => ({ id: b.id, x: b.pos[0], z: b.pos[2] })),
    regioni: Object.keys(coarse.regions).sort(),
    missioni_principali: Q.MAIN_QUESTS.map((q) => q.id), secondarie: Q.SIDE_QUESTS.map((q) => q.id),
  };

  // --- difetti della mappa attuale: DOCUMENTATI, non requisiti per la mappa futura -----------------
  const faro = pts.faro;
  const difetti = {
    faro_in_acqua: { terreno_m: r1(H(...faro)), presente: H(...faro) < WORLD.water },
    partenza_in_volo: { quota_sopra_terreno: spawn.partenza.sopra_terreno, presente: spawn.partenza.sopra_terreno > 5 },
    nessun_guado_nella_zona_giocabile: { guadi_fuori_dai_picchi: runs.filter(([a]) => region(riverX(a), a) !== 'Picchi di Gelo').length, presente: !runs.some(([a]) => region(riverX(a), a) !== 'Picchi di Gelo') },
    mare_vuoto_oltre_la_terra_m: { confine: S.bounds, terra_max: Math.max(...Object.values(extent)), fascia: S.bounds - Math.max(...Object.values(extent)) },
  };

  let validatore = null;
  if (withValidator) {
    let out = '', code = 0;
    try { out = execFileSync(process.execPath, [path.join(REPO, 'game', 'tools', 'validate.mjs')], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }); }
    catch (e) { out = e.stdout || ''; code = e.status ?? 1; }
    validatore = { exit: code, righe: out.trim().split('\n') };
  }

  return {
    nota: 'Istantanea della mappa attuale. Tempi = stime in linea d\'aria. Non è un collaudo Android.',
    risoluzione: { griglia_m: GRID, griglia_fine_m: GRID_FINE, margine_terra_km2: margin, quote_griglia_m: 100 },
    mondo: { lato_m: WORLD.size, acqua: WORLD.water, mare_di_nubi: WORLD.cloudSea, confine_volo_raggio_m: S.bounds, terra_estensione_m: extent, villaggio: WORLD.village, lago: WORLD.lake, vulcano: WORLD.volcano },
    aree: coarse, quote_terra: quote, velocita_dichiarate: S.speeds,
    punti: points, tratte: legs, attraversamenti: crossings, partenza_risveglio_sorgente: spawn,
    percorsi: courses, missioni_giocabili: playable, oggetti_a_indice: indexed, difetti_attuali: difetti, validatore,
  };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const m = await measure();
  const json = JSON.stringify(m, null, 1) + '\n';
  if (process.argv.includes('--write')) { writeFileSync(path.join(HERE, 'baseline.json'), json); console.log('baseline.json scritto'); }
  else process.stdout.write(json);
}
