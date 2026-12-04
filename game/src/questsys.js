// Motore delle missioni: passi (anelli, raggiungi, quota, raccogli, distruggi), segnalini 3D, premi.
import * as THREE from 'three';
import { ALL_QUESTS, MAIN_QUESTS, SIDE_QUESTS } from './data/quests.js';

const ringGeo = new THREE.TorusGeometry(1, 0.08, 8, 40);
const beaconGeo = new THREE.CylinderGeometry(6, 6, 1, 16, 1, true);
const crystalGeo = new THREE.OctahedronGeometry(2.4);

export class QuestSystem {
  constructor(scene, world, state, hooks) {
    this.scene = scene; this.world = world; this.gs = state; this.hooks = hooks;
    this.group = new THREE.Group(); scene.add(this.group);
    this.ringMat = new THREE.MeshBasicMaterial({ color: 0xffd36b, transparent: true, opacity: 0.95 });
    this.ringNextMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.35 });
    this.beaconMat = new THREE.MeshBasicMaterial({ color: 0xffd36b, transparent: true, opacity: 0.22, side: THREE.DoubleSide, depthWrite: false });
    this.crystalMat = new THREE.MeshBasicMaterial({ color: 0x9fe8ff });
    this.markerMat = new THREE.MeshBasicMaterial({ color: 0xff4040 });
    this.quest = null; this.stepIdx = 0; this.step = null; this.st = {};
    this.time = 0;
    if (state.s.active) this.start(state.s.active, true);
  }

  static byId(id) { return ALL_QUESTS.find((q) => q.id === id); }
  isPlayable(q) { return !!q.steps; }
  isDone(id) { return this.gs.s.completed.includes(id); }

  // La storia va avanti in ordine; le secondarie si sbloccano col proprio atto
  isUnlocked(q) {
    if (q.kind === 'main') {
      const i = MAIN_QUESTS.indexOf(q);
      return i === 0 || this.isDone(MAIN_QUESTS[i - 1].id);
    }
    const maxAct = Math.max(1, ...MAIN_QUESTS.filter((m) => this.isDone(m.id)).map((m) => m.act + 1));
    return q.act <= maxAct;
  }

  start(id, silent = false) {
    const q = QuestSystem.byId(id);
    if (!q || !this.isPlayable(q) || this.isDone(id)) { this.quest = null; this.gs.s.active = null; this.clear(); return false; }
    this.quest = q; this.gs.s.active = id; this.stepIdx = 0; this.beginStep();
    if (!silent) this.hooks.toast(`Missione: ${q.title}`, q.summary, 'quest');
    return true;
  }

  abandon() { this.quest = null; this.gs.s.active = null; this.clear(); }

  clear() { while (this.group.children.length) this.group.remove(this.group.children[0]); this.items = []; this.rings = []; this.beacon = null; }

  beginStep() {
    this.clear();
    this.step = this.quest.steps[this.stepIdx];
    this.st = { ring: 0, got: new Set(), t0: this.time };
    const s = this.step;
    if (s.type === 'rings') {
      this.rings = s.points.map((p, i) => {
        const m = new THREE.Mesh(ringGeo, i === 0 ? this.ringMat : this.ringNextMat);
        m.position.set(...p); m.scale.setScalar(s.radius);
        const nxt = s.points[i + 1] || s.points[i - 1];
        if (nxt) m.lookAt(new THREE.Vector3(...nxt));
        this.group.add(m); return m;
      });
      this.refreshRings();
    } else if (s.type === 'reach') {
      this.beacon = new THREE.Mesh(beaconGeo, this.beaconMat);
      this.beacon.position.set(s.pos[0], s.pos[1], s.pos[2]); this.beacon.scale.set(s.radius / 6, 2400, s.radius / 6);
      this.group.add(this.beacon);
    } else if (s.type === 'collect' && !s.group) {
      this.items = s.points.map((p) => { const m = new THREE.Mesh(crystalGeo, this.crystalMat); m.position.set(...p); this.group.add(m); return m; });
    }
  }

  refreshRings() {
    this.rings.forEach((m, i) => { m.visible = i >= this.st.ring && i < this.st.ring + 3; m.material = i === this.st.ring ? this.ringMat : this.ringNextMat; });
  }

  // Obiettivo corrente per HUD/minimappa
  objective() {
    if (!this.quest) return null;
    const s = this.step, out = { title: this.quest.title, label: s.label, kind: this.quest.kind, target: null, progress: '' };
    if (s.type === 'rings') { out.target = s.points[this.st.ring]; out.progress = `${this.st.ring}/${s.points.length}`; }
    if (s.type === 'reach') out.target = s.pos;
    if (s.type === 'altitude') out.progress = `quota obiettivo ${s.y} m`;
    if (s.type === 'collect') {
      if (s.group === 'eggs') { out.progress = `${this.gs.s.eggs.length}/${this.world.eggs.length}`; out.targets = this.world.eggs.filter((e, i) => !this.gs.s.eggs.includes(i)).map((e) => e.position.toArray()); out.hideTargets = true; }
      else { out.progress = `${this.st.got.size}/${s.points.length}`; out.targets = s.points.filter((p, i) => !this.st.got.has(i)); }
    }
    if (s.type === 'destroy') {
      const ts = this.world.targets.filter((t) => t.group === s.group);
      out.progress = `${ts.filter((t) => !t.alive).length}/${ts.length}`;
      out.targets = ts.filter((t) => t.alive).map((t) => t.pos.toArray());
    }
    if (s.timeLimit) out.timer = Math.max(0, s.timeLimit - (this.time - this.st.t0));
    return out;
  }

  update(dt, pos) {
    this.time += dt;
    for (const m of this.group.children) if (m.geometry === crystalGeo) { m.rotation.y += dt * 2; }
    if (this.beacon) this.beaconMat.opacity = 0.16 + Math.sin(this.time * 3) * 0.06;
    // Uova e torri sono collezionabili sempre, anche senza missione attiva
    this.world.eggs.forEach((e, i) => {
      e.rotation.y += dt;
      if (!e.visible || this.gs.s.eggs.includes(i)) { e.visible = false; return; }
      if (pos.distanceTo(e.position) < 16) { e.visible = false; this.gs.s.eggs.push(i); this.hooks.egg(i); this.checkGlobal(); }
    });
    if (!this.quest) return;
    const s = this.step;
    if (s.timeLimit && this.time - this.st.t0 > s.timeLimit) {
      this.hooks.toast('Tempo scaduto!', 'Riprova: la corsa ricomincia dal primo anello.', 'fail');
      this.hooks.sound('fail'); this.beginStep(); return;
    }
    if (s.type === 'rings') {
      const p = s.points[this.st.ring];
      if (pos.distanceTo(new THREE.Vector3(...p)) < s.radius * 1.15) {
        this.st.ring++; this.hooks.sound('ring'); this.hooks.ring?.(p);
        if (this.st.ring >= s.points.length) return this.nextStep();
        this.refreshRings();
      }
    } else if (s.type === 'reach') {
      if (pos.distanceTo(new THREE.Vector3(...s.pos)) < s.radius) this.nextStep();
    } else if (s.type === 'altitude') {
      if (pos.y >= s.y) this.nextStep();
    } else if (s.type === 'collect' && !s.group) {
      this.items.forEach((m, i) => {
        if (m.visible && pos.distanceTo(m.position) < s.radius) { m.visible = false; this.st.got.add(i); this.hooks.sound('pickup'); }
      });
      if (this.st.got.size >= s.points.length) this.nextStep();
    } else if (s.type === 'collect' && s.group === 'eggs') {
      if (this.gs.s.eggs.length >= this.world.eggs.length) this.nextStep();
    } else if (s.type === 'destroy') {
      if (this.world.targets.filter((t) => t.group === s.group).every((t) => !t.alive)) this.nextStep();
    }
  }

  // Missioni "sempre attive" (uova, torri) completate fuori dal tracciamento
  checkGlobal() {
    const g = [['s.uova', () => this.gs.s.eggs.length >= this.world.eggs.length], ['s.torri', () => this.gs.s.towers.length >= 5]];
    for (const [id, cond] of g) if (!this.isDone(id) && cond() && (!this.quest || this.quest.id !== id)) this.complete(QuestSystem.byId(id));
  }

  nextStep() {
    this.stepIdx++;
    if (this.stepIdx >= this.quest.steps.length) { const q = this.quest; this.quest = null; this.clear(); this.complete(q); return; }
    this.hooks.sound('pickup');
    this.hooks.toast('Obiettivo completato', this.quest.steps[this.stepIdx].label, 'quest');
    this.beginStep();
  }

  complete(q) {
    if (this.isDone(q.id)) return;
    this.gs.s.completed.push(q.id);
    const coins = this.gs.addCoins(q.coins);
    const mats = this.gs.addMaterials({ legno: 15 + q.act * 6, ferro: 8 + q.act * 4, cristalli: q.act >= 2 ? 3 + q.act : 0 });
    this.gs.addDragonXp(q.dragonXp);
    this.hooks.sound('questDone');
    this.hooks.toast(`Completata: ${q.title}`, `+${coins} monete · +${mats.legno} legno · +${mats.ferro} ferro${mats.cristalli ? ` · +${mats.cristalli} cristalli` : ''}`, 'done');
    this.gs.addXp(q.xp, q.title);
    // passa alla prossima missione principale giocabile
    const next = MAIN_QUESTS.find((m) => !this.isDone(m.id) && this.isUnlocked(m));
    if (this.gs.s.active === q.id || !this.quest) {
      if (next && this.isPlayable(next)) this.start(next.id);
      else {
        this.gs.s.active = null;
        const side = SIDE_QUESTS.find((m) => this.isPlayable(m) && !this.isDone(m.id) && this.isUnlocked(m));
        if (next && !this.isPlayable(next)) this.hooks.toast('Fine del prototipo della storia', `La prossima missione, "${next.title}", è progettata ma ancora in sviluppo.${side ? ` Prova le secondarie: "${side.title}".` : ''}`, 'info');
      }
    }
    this.gs.save();
  }
}
