// Vaelmar — Legami di Drago. Avvio, ciclo di gioco, combattimento, effetti.
import * as THREE from 'three';
import { buildWorld } from './world.js';
import { Dragon } from './dragon.js';
import { Flight, ChaseCamera } from './flight.js';
import { Input } from './input.js';
import { Particles } from './particles.js';
import { GameAudio } from './audio.js';
import { GameState } from './state.js';
import { QuestSystem, MarkerView } from './questsys.js';
import { City } from './city.js';
import { Ground } from './ground.js';
import { Grass } from './grass.js';
import { Villagers } from './npcs.js';
import { modelCfg } from './models.js';
import { UI } from './ui.js';
import { heightAt, region, WORLD } from './terrain.js';
import { DRAGON_SPECIES, CITY_BUILDINGS } from './data/progression.js';
import { questXp } from './data/quests.js';
import { SaveManager } from './save/saveManager.js';
import { browserStorage, KEYS } from './save/storage.js';
import { newState } from './state.js';
import { CONTENT_VERSION } from './story/content/version.js';
import { resolveBoot } from './saveui.js';
import { Characters } from './chars/manager.js';
import { devCharsEnabled } from './chars/devflag.js';
import { createDialogue } from './dialogue/index.js';
import { Lab } from './devlab/lab.js';
import { createTalkLog } from './devlab/talklog.js';
import { prefixedStorage } from './devlab/storage.js';

// Versione dell'app: unica fonte VERSION_NAME di android/build.sh (iniettata da esbuild come __APP_VERSION__).
// Eseguito senza build (browser, sviluppo) vale 'dev'.
// eslint-disable-next-line no-undef
const APP_VERSION = typeof __APP_VERSION__ === 'string' ? __APP_VERSION__ : 'dev';
// Personaggi principali (F1.3): solo negli ambienti di prova, con ?dev=chars; mai nell'APK, mai salvato.
const DEV_CHARS = devCharsEnabled({ build: APP_VERSION, search: location.search });

const $ = (id) => document.getElementById(id);
const canvas = $('c');
const isTouch = matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;
// Qualità grafica: alta (PC), media (telefono), bassa (telefoni economici). Si cambia in Opzioni.
const saves = new SaveManager({ storage: browserStorage(), defaults: newState, contentVersion: CONTENT_VERSION, app: APP_VERSION });
let BOOT = saves.load();
let savedQ = BOOT.game?.settings?.quality;
// come nella 0.8.2: se il salvataggio non indica una qualità valida, si usa quella scritta nella v1 grezza (anche se illeggibile come partita)
if (!['alta', 'media', 'bassa'].includes(savedQ)) try { savedQ = JSON.parse(localStorage.getItem(KEYS.v1))?.settings?.quality; } catch { /* nessun salvataggio */ }
// res = risoluzione interna del lato corto (sempre fra 720p e 1080p)
const QUALITY = { alta: { k: 1, reflect: true, reflectRes: 768, shadows: true, shadowRes: 2048, res: 1080 },
  media: { k: 0.6, reflect: false, reflectRes: 512, shadows: true, shadowRes: 1024, res: 900 },
  bassa: { k: 0.4, reflect: false, reflectRes: 256, shadows: false, shadowRes: 512, res: 720 } };
const qName = QUALITY[savedQ] ? savedQ : (isTouch ? 'media' : 'alta');
const Q = QUALITY[qName];
const quality = Q.k;
if (isTouch) document.body.classList.add('touch');

// antialiasing sempre attivo: bordi puliti, niente sgranatura
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
// Risoluzione interna: minimo 720p, massimo 1080p sul lato corto. Se il telefono non regge 50+ fps
// scende a passi di 90 righe (mai sotto 720p) e risale quando c'è margine.
const RES_MIN = 720, RES_MAX = 1080;
let resNow = Q.res;
const applyPR = () => {
  resNow = Math.min(RES_MAX, Math.max(RES_MIN, resNow));
  renderer.setPixelRatio(resNow / Math.max(1, Math.min(innerWidth, innerHeight)));
  renderer.setSize(innerWidth, innerHeight);
};
applyPR();
const perf = { t: 0, n: 0, cool: 3 };
function adaptRes(dt) {
  perf.t += dt; perf.n++; perf.cool -= dt;
  if (perf.t < 2) return;
  const avg = perf.t / perf.n; perf.t = 0; perf.n = 0;
  if (perf.cool > 0) return;
  if (avg > 1 / 48 && resNow > RES_MIN) { resNow -= 90; applyPR(); perf.cool = 4; }
  else if (avg < 1 / 58 && resNow < Q.res) { resNow += 90; applyPR(); perf.cool = 6; }
}
renderer.shadowMap.enabled = Q.shadows;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.shadowMap.autoUpdate = false; let shadowTick = false;
renderer.setSize(innerWidth, innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(68, innerWidth / innerHeight, 0.5, 16000);
addEventListener('resize', () => { applyPR(); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); });

const game = { paused: true, running: false, qName, renderer, scene, saves, res: () => Math.round(resNow) };
window.__game = game; // utile per i test automatici

function boot() {
  $('loading').textContent = 'Costruisco l\'arcipelago…';
  modelCfg.hd = qName === 'alta';
  const world = buildWorld(scene, quality, Q);
  // Luce ambientale realistica: il cielo (e un suolo erboso) diventano una mappa d'ambiente PBR,
  // così pelle, metallo e scaglie dei modelli riflettono il cielo invece di restare spenti.
  {
    const envScene = new THREE.Scene();
    envScene.add(new THREE.Mesh(new THREE.SphereGeometry(100, 32, 16), world.skyMat));
    const grd = new THREE.Mesh(new THREE.CircleGeometry(100, 32), new THREE.MeshBasicMaterial({ color: 0x4f6234 }));
    grd.rotation.x = -Math.PI / 2; grd.position.y = -2; envScene.add(grd);
    const pm = new THREE.PMREMGenerator(renderer);
    scene.environment = pm.fromScene(envScene, 0.02).texture;
    scene.environmentIntensity = 0.75;
    pm.dispose();
  }
  const gs = new GameState((ev, d) => onEvent(ev, d), saves, BOOT);
  const input = new Input(canvas);
  input.invertY = gs.s.settings.invertY;
  const audio = new GameAudio(); audio.musicOn = gs.s.settings.music;
  const sp = DRAGON_SPECIES.find((s) => s.id === gs.s.dragon.species) || DRAGON_SPECIES[0];
  const dragon = new Dragon(sp);
  scene.add(dragon.group);
  const flight = new Flight();
  if (gs.s.pos) flight.pos.fromArray(gs.s.pos);
  flight.stamina = gs.dragonStats.stamina; flight.hp = gs.dragonStats.hp;
  const chase = new ChaseCamera(camera);
  const particles = new Particles(scene);
  const city = new City(scene); city.build(gs.s.city);
  for (const b of CITY_BUILDINGS) world.colliders.push({ x: b.pos[0], z: b.pos[2], r: { sala: 18, stalle: 15, fucina: 11, mercato: 12, torre: 8, porto: 14 }[b.id] });
  const ground = new Ground(scene, world.colliders);
  const grass = new Grass(scene, qName);
  const villagers = new Villagers(scene, world.colliders, qName);
  // nel riflesso dell'acqua non servono: risparmio un secondo disegno di erba e personaggi
  world.reflectHide.push(...[grass.mesh, ground.rider, ground.pet, ...villagers.list.map((v) => v.group)].filter(Boolean));
  let chars = null, dialogue = null, lab = null;
  if (DEV_CHARS) {
    const buildings = {};
    for (const b of CITY_BUILDINGS) { const c = world.colliders.find((k) => k.x === b.pos[0] && k.z === b.pos[2]); if (c) buildings[b.id] = c; }
    chars = new Characters({ scene, colliders: world.colliders, heightAt, region, village: WORLD.village, buildings, quality: qName, story: gs.story, dev: true, reflectHide: world.reflectHide });
    chars.attachInput({ canvas, input, talkButton: $('btn-talk') });
    // motore dialoghi (F1.4): solo qui, dietro lo stesso interruttore; legge lo stato narrativo senza scriverlo
    // laboratorio F1.6: missione tecnica con il passo "Parla", registro e salvataggi di prova isolati (prefisso)
    const talkLog = createTalkLog();
    dialogue = createDialogue({ chars, panelEl: $('dlg'), canvas, getState: () => gs.story, talk: talkLog });
    lab = new Lab({ storage: prefixedStorage(browserStorage()), h: heightAt, talkLog, view: new MarkerView(scene), app: APP_VERSION, retryMs: 1000,
      hooks: { toast: (t, x, k) => game.ui?.toast(t, x, k), sound: (n) => game.audio?.[n]?.() } });
  }
  Object.assign(game, { world, gs, input, audio, dragon, flight, chase, particles, city, ground, grass, villagers, chars, dialogue, lab });
  const qs = new QuestSystem(scene, world, gs, {
    toast: (t, x, k) => ui.toast(t, x, k), sound: (n) => audio[n]?.(), egg: onEgg,
    ring: (p) => particles.burst(new THREE.Vector3(...p), 30, { color: new THREE.Color(1, 0.85, 0.4), speed: 25, size: 3, life: 0.7 }),
  });
  game.qs = qs;
  const ui = new UI(game); game.ui = ui;

  // ripristina obiettivi già distrutti
  world.targets.forEach((t, i) => {
    if ((t.group === 'towers' && gs.s.towers.includes(world.targets.filter((x) => x.group === 'towers').indexOf(t))) || (t.group === 'galleon' && gs.s.galleonDown)) {
      t.alive = false; t.mesh.visible = false;
    }
  });
  qs.checkGlobal();

  // tasti di menu
  addEventListener('keydown', (e) => {
    if (!game.running || e.target.tagName === 'INPUT') return;
    const map = { KeyJ: 'diario', KeyM: 'mappa', KeyB: 'citta', KeyK: 'drago', KeyL: 'livelli', KeyP: 'opzioni', Tab: 'diario' };
    if (map[e.code]) { if (ui.isOpen && ui.tab === map[e.code]) ui.close(); else ui.open(map[e.code]); }
    if (e.code === 'Escape' && ui.isOpen) ui.close();
  });
  document.addEventListener('pointerlockchange', () => {
    if (!input.locked && game.running && !ui.isOpen && !isTouch) { /* il suggerimento a schermo invita a ricliccare */ }
  });

  $('play').disabled = false; $('play').textContent = gs.s.completed.length || gs.s.level > 1 ? 'Continua' : 'Gioca';
  $('loading').textContent = `Mondo pronto: ${world.treeCount} alberi, ${world.islands.length} isole volanti.`;
  const startGame = () => {
    $('title').classList.add('off'); $('hud').classList.add('on');
    if (isTouch) $('touch').classList.add('on'); else canvas.requestPointerLock?.();
    audio.start(); game.running = true; game.paused = false;
    game.lab?.start();
    if (!gs.s.completed.length && gs.s.active === 'm1.1') ui.toast('Atto I — Ali nella Tempesta', 'Brace ti ha accettato. Segui gli anelli di luce attorno al faro.', 'quest');
  };
  $('play').onclick = startGame;
  updateMountButton();
  // Hook per l'app Android: tasto Indietro e passaggio in background
  game.onBack = () => { if (!game.running) return; if (game.dialogue?.back()) return; if (ui.isOpen) ui.close(); else ui.open('diario'); };
  game.onAppPause = () => { gs.s.pos = savePos(); gs.save(); audio.ctx?.suspend(); if (game.running && !ui.isOpen) ui.open('diario'); };
  $('newgame').onclick = () => {
    if (gs.s.completed.length && !confirm('Nuova partita? I progressi attuali verranno conservati in una copia di sicurezza, ripristinabile da Opzioni.')) return;
    const r = gs.reset(); if (r.ok) location.reload(); else alert(saves.describe(r) + (r.note ? `\n${r.note}` : ''));
  };
  setInterval(() => { if (game.running) { gs.s.pos = savePos(); gs.save(); } }, 5000);
  requestAnimationFrame(loop);
  for (const n of BOOT.notes || []) ui.toast('Salvataggio', n, 'info');
}

// ---------- Eventi di progressione ----------
function onEvent(ev, d) {
  const { ui, audio } = game;
  if (!ui) return;
  if (ev === 'levelup') {
    audio.levelUp();
    ui.toast(`Livello ${d.level}!`, d.items.map((i) => i.label).join(' · ') + ` · +${d.coins} monete`, 'levelup');
    for (const it of d.items) if (it.type === 'egg') ui.toast('Un uovo si è schiuso!', `${it.label}: sceglilo nel pannello Drago (K).`, 'quest');
  } else if (ev === 'save') {
    // Avviso una sola volta per serie di errori; e quando il salvataggio torna a funzionare
    if (!d.ok && !game.saveWarned) { game.saveWarned = true; ui.toast('Salvataggio non riuscito', game.saves.describe(d), 'fail'); }
    else if (d.ok && game.saveWarned) { game.saveWarned = false; ui.toast('Salvataggio riuscito', 'I progressi sono di nuovo al sicuro.', 'done'); }
  } else if (ev === 'dragonlevel') {
    ui.toast(`Brace sale al livello ${d.level}`, 'Più veloce, più resistente, fiamma più calda.', 'done');
  }
}
function onEgg(i) {
  const { gs, audio, ui } = game;
  audio.pickup();
  const m = gs.addMaterials({ cristalli: 6 });
  ui.toast(`Uovo perduto trovato (${gs.s.eggs.length}/${game.world.eggs.length})`, `+${m.cristalli} cristalli`, 'done');
  gs.addXp(Math.round(questXp(4, gs.s.level)), 'Uovo'); gs.save();
}

// ---------- Scendere e salire dal drago ----------
// a piedi si salva la posizione del drago un po' più in alto: al riavvio si riparte in volo
function savePos() { const g = game.ground; return g.walking ? [g.petPos.x, g.petPos.y + 30, g.petPos.z] : game.flight.pos.toArray(); }
function toggleMount() {
  const { ground, flight, ui, audio, chase } = game;
  if (ground.phase === 'fly') {
    const why = ground.landBlock(flight);
    if (why) { ui.toast('Non puoi atterrare qui', why, 'fail'); return; }
    ground.startLanding(flight); audio.flap(1);
  } else if (ground.phase === 'walk') {
    if (ground.tryMount()) { ground.mount(flight); onMounted(); chase.init = false; }
    else ui.toast('Chiami il tuo drago', 'Arriva da te: quando è vicino sali in sella.', 'quest');
  }
  updateMountButton();
}
function onMounted() { game.audio.flap(1.2); game.chase.init = false; updateMountButton(); }
function updateMountButton() {
  const b = $('btn-mount'); if (!b) return;
  b.textContent = game.ground.phase === 'fly' ? 'SCENDI' : 'SALI';
  document.body.classList.toggle('onfoot', game.ground.phase !== 'fly');
  const run = $('btn-boost'); if (run) run.textContent = game.ground.phase === 'fly' ? 'SCATTO' : 'CORRI';
}

// ---------- Combattimento ----------
const shots = [], bolts = [];
let fireCd = 0;
const tmp = new THREE.Vector3(), mouthW = new THREE.Vector3();
const FIRE_COL = new THREE.Color(1, 0.45, 0.12), BLUE_COL = new THREE.Color(0.35, 0.6, 1), SPLASH = new THREE.Color(0.85, 0.92, 1), SMOKE = new THREE.Color(0.35, 0.3, 0.28);

function breathe() {
  const { dragon, flight, audio, gs } = game;
  dragon.head.localToWorld(mouthW.copy(dragon.mouth));
  const dbl = gs.s.abilities.some((a) => a.startsWith('Doppio Soffio'));
  const offs = dbl ? [-1.2, 1.2] : [0];
  for (const o of offs) {
    const p = mouthW.clone().addScaledVector(flight.right, o);
    shots.push({ pos: p, vel: flight.forward.clone().multiplyScalar(flight.speed + 210), life: 2.2 });
  }
  gs.s.stats.fireballs++;
  audio.fire();
}

function updateCombat(dt, t) {
  const { world, particles, flight, gs, audio, ui, chase } = game;
  const blue = gs.s.abilities.some((a) => a.startsWith('Fiamma Blu'));
  for (let i = shots.length - 1; i >= 0; i--) {
    const s = shots[i]; s.life -= dt; s.pos.addScaledVector(s.vel, dt); s.vel.y -= 12 * dt;
    particles.emit(s.pos, tmp.set((Math.random() - 0.5) * 6, (Math.random() - 0.5) * 6, (Math.random() - 0.5) * 6), blue ? BLUE_COL : FIRE_COL, 3.2, 0.35, 2.2);
    let hit = s.life <= 0 || s.pos.y < Math.max(heightAt(s.pos.x, s.pos.z), WORLD.water);
    for (const tg of world.targets) {
      if (!tg.alive || s.pos.distanceTo(tg.pos) > tg.radius + 3) continue;
      hit = true; tg.hp -= gs.dragonStats.fire;
      particles.burst(s.pos, 18, { color: FIRE_COL, speed: 22, size: 4, life: 0.5 });
      if (tg.hp <= 0) destroyTarget(tg);
      break;
    }
    if (hit) { if (s.life > 0) particles.burst(s.pos, 14, { color: blue ? BLUE_COL : FIRE_COL, speed: 16, size: 3.5, life: 0.5 }); shots.splice(i, 1); }
  }
  // Le baliste e le torri sparano dardi al giocatore
  for (const tg of world.targets) {
    if (!tg.alive) continue;
    const d = tg.pos.distanceTo(flight.pos);
    tg.cd = (tg.cd ?? Math.random() * 2) - dt;
    if (d < 480 && tg.cd <= 0 && game.ground.phase === 'fly') {
      tg.cd = tg.group === 'towers' ? 2.2 : 3.2;
      const lead = flight.pos.clone().addScaledVector(flight.forward, flight.speed * (d / 230));
      bolts.push({ pos: tg.pos.clone().add(new THREE.Vector3(0, 4, 0)), vel: lead.sub(tg.pos).normalize().multiplyScalar(230), life: 3 });
    }
  }
  for (let i = bolts.length - 1; i >= 0; i--) {
    const b = bolts[i]; b.life -= dt; b.pos.addScaledVector(b.vel, dt);
    particles.emit(b.pos, tmp.set(0, 0, 0), SMOKE, 1.6, 0.4, 1.5);
    if (b.pos.distanceTo(flight.pos) < 5.5 && flight.rollT <= 0) {
      flight.hp -= 9; ui.dmg = 1; chase.shake = 0.35; audio.hit(); bolts.splice(i, 1); continue;
    }
    if (b.life <= 0) bolts.splice(i, 1);
  }
}

function destroyTarget(tg) {
  const { world, particles, audio, gs, ui, chase, flight } = game;
  tg.alive = false; audio.explosion();
  if (flight.pos.distanceTo(tg.pos) < 200) chase.shake = 0.5;
  particles.burst(tg.pos, 60, { color: FIRE_COL, speed: 40, size: 7, life: 1.1, grow: 2 });
  particles.burst(tg.pos, 40, { color: SMOKE, speed: 18, size: 9, life: 2.2, grow: 2.2, grav: -6 });
  if (tg.group === 'towers') {
    const idx = world.targets.filter((x) => x.group === 'towers').indexOf(tg);
    tg.falling = 0; gs.s.towers.push(idx);
    const m = gs.addMaterials({ ferro: 25 });
    ui.toast(`Torre della Catena abbattuta (${gs.s.towers.length}/5)`, `+${m.ferro} ferro`, 'done');
    gs.addXp(questXp(5, gs.s.level), 'Torre');
    game.qs.checkGlobal();
  } else {
    tg.mesh.visible = false;
    if (world.targets.filter((x) => x.group === 'galleon').every((x) => !x.alive)) { gs.s.galleonDown = true; ui.toast('Il galeone è disarmato!', 'Le vele rosse si ritirano verso il Mare di Cenere.', 'done'); }
  }
  gs.save();
}

// ---------- Ciclo principale ----------
let last = performance.now(), t = 0, prevSin = 0, splashCd = 0, lastRegion = '', regionCd = 0;
function loop(now) {
  requestAnimationFrame(loop);
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  if (game.running && !game.paused) adaptRes(dt);
  const { world, input, flight, dragon, chase, particles, gs, qs, ui, audio, ground } = game;
  if (!world) return;
  if (!game.paused) {
    t += dt; gs.s.stats.playTime += dt;
    const stats = gs.dragonStats;
    const before = flight.pos.clone();
    // Scendere / salire dal drago (G o pulsante)
    if (input.wasPressed('KeyG') && !game.dialogue?.active) toggleMount();
    let a = { pitch: 0, yaw: 0, boost: false, fire: false, up: false, brake: false };
    if (ground.phase === 'fly') { a = input.axes(dt); flight.update(dt, a, stats); }
    else if (ground.phase === 'landing') { input.axes(dt); ground.updateLanding(dt, flight); if (ground.walking) updateMountButton(); }
    else {
      const mv = input.move();
      // dialogo aperto (e finché i comandi tenuti non vengono rilasciati): Arin resta fermo, la telecamera no
      if (game.dialogue?.blocksMove(input)) { mv.x = 0; mv.y = 0; mv.run = false; }
      ground.update(dt, mv, flight);
      if (ground.calling && ground.petPos.distanceTo(ground.pos) <= 7) { ground.mount(flight); onMounted(); }
    }
    gs.s.stats.distance += before.distanceTo(flight.pos);
    gs.addDragonXp(before.distanceTo(flight.pos) * 0.006);
    if (ground.phase === 'fly' && input.wasPressed('KeyQ')) flight.barrelRoll(1) && audio.flap(0.8);
    if (ground.phase === 'fly' && input.wasPressed('KeyE')) flight.barrelRoll(-1) && audio.flap(0.8);
    fireCd -= dt;
    if (a.fire && fireCd <= 0) { breathe(); fireCd = 0.24; }

    for (const ev of flight.events) {
      if (ev === 'impact') { ui.dmg = 1; chase.shake = 0.4; audio.hit(); particles.burst(flight.pos, 20, { color: new THREE.Color(0.5, 0.45, 0.35), speed: 15, size: 3, life: 0.8, grav: 10 }); }
      if (ev === 'bigflap') { audio.flap(1.2); particles.burst(flight.pos.clone().add(new THREE.Vector3(0, -2, 0)), 16, { color: new THREE.Color(0.8, 0.85, 0.95), speed: 14, size: 2.5, life: 0.6 }); }
    }
    splashCd -= dt;
    if ((flight.events.includes('splash') || flight.skimming) && splashCd <= 0) {
      splashCd = 0.03;
      const base = flight.pos.clone(); base.y = WORLD.water + 0.3;
      const strength = flight.events.includes('splash') ? 1 : Math.max(0, 1 - (flight.pos.y - WORLD.water - 2.6) / 7);
      for (let k = 0; k < 3; k++) particles.emit(base.clone().addScaledVector(flight.right, (Math.random() - 0.5) * 8),
        tmp.set((Math.random() - 0.5) * 10, 8 + Math.random() * 16 * strength, (Math.random() - 0.5) * 10).addScaledVector(flight.forward, -flight.speed * 0.25), SPLASH, 2 + strength * 2.5, 0.9, 1.8, 30);
      if (Math.random() < 0.08) audio.splash();
    }
    if (flight.hp <= 0) {
      ui.toast('Brace è caduto!', 'Vi siete risvegliati al faro di Corvaldo.', 'fail'); audio.fail();
      flight.pos.set(WORLD.village.x + 40, 120, WORLD.village.z - 260); flight.speed = 50; flight.pitch = 0; flight.hp = stats.hp; flight.stamina = stats.stamina; chase.init = false;
      if (qs.quest) qs.beginStep();
      game.lab?.playerDown();
    }
    // Scoperta delle regioni
    regionCd -= dt;
    const r = region(flight.pos.x, flight.pos.z);
    if (r !== lastRegion && regionCd <= 0) {
      lastRegion = r; regionCd = 2;
      if (!gs.s.regions.includes(r)) {
        gs.s.regions.push(r);
        if (gs.s.regions.length > 1) { ui.toast(`Nuova regione: ${r}`, 'Scoperta registrata sulla mappa.', 'quest'); gs.addXp(questXp(3, gs.s.level), 'Esplorazione'); }
      }
    }
    // torri che crollano
    for (const tg of world.targets) if (tg.falling !== undefined && tg.falling < 1.5) {
      tg.falling += dt; tg.mesh.rotation.z = Math.min(1.4, tg.falling * tg.falling * 0.9); tg.mesh.position.y -= dt * 6;
      if (tg.falling >= 1.5) tg.mesh.visible = false;
    }
    updateCombat(dt, t);
    qs.update(dt, flight.pos);
    if (game.lab && game.running) game.lab.update(dt, game.ground.walking ? game.ground.pos : flight.pos);
  }
  const onFoot = game.ground.walking;
  dragon.group.visible = !onFoot;
  if (!onFoot) {
    flight.applyTo(dragon.group);
    dragon.update(dt, { flap: flight.flap, dive: flight.dive, speed: flight.speed, turn: flight.turn, pitch: flight.pitchIn });
  }
  const sn = Math.sin(dragon.phase);
  if (!game.paused && prevSin > 0 && sn <= 0 && flight.flap > 0.35) audio.flap(flight.flap * 0.7);
  prevSin = sn;
  let sf = 0;
  if (onFoot) game.ground.updateCamera(dt, camera); else { sf = chase.update(dt, flight); if (game.ground.phase === 'fly') game.ground.cam.init = false; }
  audio.setWind(game.paused || onFoot ? 0 : flight.speed, flight.pos.y);
  // ombre ridisegnate a fotogrammi alterni (o subito, se il sole si è spostato): metà lavoro, ritardo invisibile
  shadowTick = !shadowTick;
  if (world.followSun(flight.pos) || shadowTick) renderer.shadowMap.needsUpdate = true;
  world.update(dt, camera, t);
  game.grass.update(dt, flight.pos, t);
  if (!game.paused) game.villagers.update(dt, flight.pos);
  if (game.chars) game.chars.update(dt, { player: game.ground.walking ? game.ground.pos : flight.pos, phase: game.ground.phase, camera,
    uiOpen: game.ui?.isOpen, paused: game.paused, talkKey: input.wasPressed('KeyT') && !game.dialogue?.active, isTouch });
  particles.update(dt, renderer.domElement.height / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2)));
  if (game.running) ui.update(dt, flight, sf, qs.objective());
  input.endFrame();
  renderer.render(scene, camera);
}

// lascia disegnare la schermata del titolo prima della generazione del mondo
setTimeout(async () => {
  try { BOOT = await resolveBoot(saves, BOOT); boot(); } catch (e) { $('loading').textContent = 'Errore durante il caricamento: ' + e.message; console.error(e); }
}, 30);
