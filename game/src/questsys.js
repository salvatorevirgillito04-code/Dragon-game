// Motore delle missioni (F1.5): adattatore sottile sul director (questcore.js) + segnalini 3D.
// Stessa interfaccia di prima per main.js e ui.js. I 5 tipi di passo sono in story/steps/.
import * as THREE from 'three';
import { QuestCore } from './questcore.js';

const ringGeo = new THREE.TorusGeometry(1, 0.08, 8, 40);
const beaconGeo = new THREE.CylinderGeometry(6, 6, 1, 16, 1, true);
const crystalGeo = new THREE.OctahedronGeometry(2.4);

// Segnalini richiesti dai passi tramite port.marker: anelli, colonna di luce, cristalli (stesso aspetto di prima)
// (esportato per il laboratorio di prova F1.6, che usa una propria istanza)
export class MarkerView {
  constructor(scene) {
    this.group = new THREE.Group(); scene.add(this.group);
    this.ringMat = new THREE.MeshBasicMaterial({ color: 0xffd36b, transparent: true, opacity: 0.95 });
    this.ringNextMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.35 });
    this.beaconMat = new THREE.MeshBasicMaterial({ color: 0xffd36b, transparent: true, opacity: 0.22, side: THREE.DoubleSide, depthWrite: false });
    this.crystalMat = new THREE.MeshBasicMaterial({ color: 0x9fe8ff });
    this.items = new Map();
  }
  add(id, s) {
    this.remove(id);
    let m;
    if (s.kind === 'ring') {
      m = new THREE.Mesh(ringGeo, s.current ? this.ringMat : this.ringNextMat);
      m.position.set(...s.pos); m.scale.setScalar(s.radius);
      if (s.look) m.lookAt(new THREE.Vector3(...s.look));
    } else if (s.kind === 'beacon') {
      m = new THREE.Mesh(beaconGeo, this.beaconMat);
      m.position.set(s.pos[0], s.pos[1], s.pos[2]); m.scale.set(s.radius / 6, 2400, s.radius / 6);
    } else if (s.kind === 'crystal') {
      m = new THREE.Mesh(crystalGeo, this.crystalMat); m.position.set(...s.pos);
    } else return;
    if (s.visible === false) m.visible = false;
    m.userData.kind = s.kind; this.items.set(id, m); this.group.add(m);
  }
  update(id, p) {
    const m = this.items.get(id); if (!m) return;
    if ('visible' in p) m.visible = p.visible;
    if ('current' in p && m.userData.kind === 'ring') m.material = p.current ? this.ringMat : this.ringNextMat;
  }
  remove(id) { const m = this.items.get(id); if (m) { this.group.remove(m); this.items.delete(id); } }
  tick(dt, time) {
    let beacon = false;
    for (const m of this.items.values()) { if (m.geometry === crystalGeo) m.rotation.y += dt * 2; else if (m.geometry === beaconGeo) beacon = true; }
    if (beacon) this.beaconMat.opacity = 0.16 + Math.sin(time * 3) * 0.06;
  }
}

export class QuestSystem extends QuestCore {
  constructor(scene, world, state, hooks) {
    super({ world, gs: state, hooks, view: new MarkerView(scene), retryMs: 1000 });
  }
}
