// Modello procedurale del drago (Ombravento "Brace") con cavaliere e mantello rosso.
// Avanti = +Z, su = +Y. Animazioni: battito, planata, picchiata, coda, mantello.
import * as THREE from 'three';
import { loadModel, fitted } from './models.js';

function wingShape(points) {
  const s = new THREE.Shape();
  s.moveTo(points[0][0], points[0][1]);
  for (let i = 1; i < points.length; i++) s.lineTo(points[i][0], points[i][1]);
  s.closePath();
  return new THREE.ShapeGeometry(s).rotateX(Math.PI / 2);
}

export class Dragon {
  constructor(species = { color: 0x1a1a22, accent: 0xb3261e }) {
    this.group = new THREE.Group();
    this.root = new THREE.Group(); // ruota per rollio visivo
    this.group.add(this.root);
    const skin = new THREE.MeshStandardMaterial({ color: species.color, roughness: 0.55, metalness: 0.15, flatShading: true });
    const belly = new THREE.MeshStandardMaterial({ color: new THREE.Color(species.color).lerp(new THREE.Color(0x555566), 0.35), roughness: 0.7, flatShading: true });
    const accent = new THREE.MeshStandardMaterial({ color: species.accent, roughness: 0.5, emissive: species.accent, emissiveIntensity: 0.25, flatShading: true });
    const membrane = new THREE.MeshStandardMaterial({ color: new THREE.Color(species.color).lerp(new THREE.Color(0x2a1418), 0.4), roughness: 0.8, side: THREE.DoubleSide });
    this.materials = { skin, belly, accent, membrane };

    // Corpo
    const body = new THREE.Mesh(new THREE.SphereGeometry(1, 14, 10), skin);
    body.scale.set(1.25, 1.05, 3.0);
    const chest = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 8), belly);
    chest.scale.set(1.05, 0.8, 2.2); chest.position.set(0, -0.35, 0.6);
    this.root.add(body, chest);

    // Collo e testa
    this.neck = new THREE.Group(); this.neck.position.set(0, 0.4, 2.6); this.root.add(this.neck);
    let parent = this.neck;
    this.neckSegs = [];
    for (let i = 0; i < 3; i++) {
      const seg = new THREE.Group(); seg.position.set(0, i === 0 ? 0 : 0.25, i === 0 ? 0 : 0.9);
      const m = new THREE.Mesh(new THREE.SphereGeometry(0.62 - i * 0.07, 10, 8), skin); m.scale.z = 1.4;
      seg.add(m); parent.add(seg); parent = seg; this.neckSegs.push(seg);
    }
    this.head = new THREE.Group(); this.head.position.set(0, 0.2, 1.0); parent.add(this.head);
    const skull = new THREE.Mesh(new THREE.SphereGeometry(0.62, 12, 8), skin); skull.scale.set(1.1, 0.8, 1.2);
    const snout = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.45, 1.3), skin); snout.position.set(0, -0.12, 0.9);
    const jaw = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.2, 1.2), belly); jaw.position.set(0, -0.38, 0.75);
    this.head.add(skull, snout, jaw);
    const eyeMat = new THREE.MeshBasicMaterial({ color: 0x9cff6b });
    for (const sx of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 6), eyeMat); eye.position.set(0.42 * sx, 0.12, 0.45);
      const horn = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.9, 6), accent); horn.position.set(0.3 * sx, 0.45, -0.35); horn.rotation.x = -1.1;
      const ear = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.7, 4), skin); ear.position.set(0.5 * sx, 0.25, -0.2); ear.rotation.set(-1.2, 0, -0.5 * sx);
      this.head.add(eye, horn, ear);
    }
    this.mouth = new THREE.Vector3(0, -0.2, 1.6); // punto di uscita del soffio (spazio testa)

    // Coda
    this.tail = [];
    parent = new THREE.Group(); parent.position.set(0, 0.1, -2.7); this.root.add(parent);
    for (let i = 0; i < 9; i++) {
      const seg = new THREE.Group(); seg.position.z = i === 0 ? 0 : -0.75;
      const r = 0.55 * (1 - i / 10);
      const m = new THREE.Mesh(new THREE.SphereGeometry(r, 8, 6), skin); m.scale.z = 1.6;
      seg.add(m);
      if (i % 2 === 0) { const sp = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.4, 4), accent); sp.position.y = r; sp.rotation.x = -0.5; seg.add(sp); }
      parent.add(seg); parent = seg; this.tail.push(seg);
    }
    const fin = wingShape([[0, 0.2], [0.9, -0.4], [0.2, -0.9], [0, -0.6], [-0.2, -0.9], [-0.9, -0.4]]);
    const finM = new THREE.Mesh(fin, membrane); finM.position.z = -0.3; parent.add(finM);

    // Spine dorsali
    for (let i = 0; i < 6; i++) {
      const sp = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.45, 4), accent);
      sp.position.set(0, 1.0, 1.6 - i * 0.7); sp.rotation.x = -0.4; this.root.add(sp);
    }

    // Zampe
    for (const sx of [-1, 1]) for (const z of [1.2, -1.4]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.14, 1.2, 6), skin);
      leg.position.set(0.75 * sx, -0.95, z); leg.rotation.x = 0.9; this.root.add(leg);
    }

    // Ali
    this.wings = [];
    for (const side of [1, -1]) {
      const shoulder = new THREE.Group(); shoulder.position.set(0.9 * side, 0.6, 1.0);
      const inner = new THREE.Mesh(wingShape([[0, 0.6], [4.2, 0.8], [4.2, -2.4], [2.6, -2.0], [1.2, -3.0], [0, -2.6]]), membrane);
      const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.18, 4.2, 6).rotateZ(Math.PI / 2), skin); arm.position.set(2.1, 0, 0.7);
      const elbow = new THREE.Group(); elbow.position.set(4.2, 0, 0.8);
      const outer = new THREE.Mesh(wingShape([[0, 0], [2.4, 0.3], [6.0, -0.9], [4.6, -2.0], [3.7, -1.4], [2.8, -2.9], [1.8, -2.0], [0.8, -3.2], [0, -3.2]]), membrane);
      const fore = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.13, 6.1, 6).rotateZ(Math.PI / 2 - 0.18), skin); fore.position.set(3.0, 0, -0.3);
      const claw = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.5, 4), accent); claw.position.set(0, 0.2, 0.1);
      elbow.add(outer, fore, claw);
      shoulder.add(inner, arm, elbow);
      if (side < 0) shoulder.scale.x = -1;
      this.root.add(shoulder);
      this.wings.push({ shoulder, elbow, side });
    }

    // Cavaliere con mantello rosso
    this.rider = new THREE.Group(); this.rider.position.set(0, 1.25, 1.1);
    const cloth = new THREE.MeshStandardMaterial({ color: 0x5a4632, roughness: 0.9, flatShading: true });
    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.9, 0.45), cloth); torso.position.y = 0.55; torso.rotation.x = 0.35;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.26, 10, 8), new THREE.MeshStandardMaterial({ color: 0xd9a77c, roughness: 0.8 }));
    head.position.set(0, 1.15, 0.2);
    const hair = new THREE.Mesh(new THREE.SphereGeometry(0.28, 10, 8, 0, 6.28, 0, 1.7), new THREE.MeshStandardMaterial({ color: 0xe8e0c8, roughness: 1 }));
    hair.position.copy(head.position).add(new THREE.Vector3(0, 0.04, -0.03));
    const legs = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.3, 0.6), cloth); legs.position.set(0, 0.05, 0.1);
    this.rider.add(torso, head, hair, legs);
    const capeGeo = new THREE.PlaneGeometry(0.9, 2.2, 4, 10).translate(0, -1.1, 0);
    this.capeBase = capeGeo.attributes.position.array.slice();
    this.cape = new THREE.Mesh(capeGeo, new THREE.MeshStandardMaterial({ color: 0xb3171b, roughness: 0.85, side: THREE.DoubleSide }));
    this.cape.position.set(0, 0.95, -0.15); this.cape.rotation.x = -1.25;
    this.rider.add(this.cape);
    this.root.add(this.rider);

    this.group.traverse((o) => { if (o.isMesh) o.castShadow = true; });
    this.phase = 0;
    this.time = 0;
    this.wingU = { uFlap: { value: 0 }, uTip: { value: 0 }, uFold: { value: 0 } };
    this.useModels();
  }

  // Drago e cavaliere realistici (Tripo 3D). Le ali battono con uno shader: nessuno scheletro necessario.
  async useModels() {
    const [src, riderSrc] = await Promise.all([loadModel('dragon'), loadModel('rider')]);
    if (!src) return;
    const model = src.clone(true);
    // Tripo ha generato due ali sovrapposte su un lato: le tolgo e rifletto l'ala buona; la testa va verso +Z
    const pts = [];
    model.traverse((o) => {
      if (!o.isMesh) return;
      o.geometry = mirrorGoodWing(o.geometry, 0.09); o.geometry.rotateY(Math.PI);
      const pa = o.geometry.attributes.position;
      for (let i = 0; i < pa.count; i += 3) pts.push(new THREE.Vector3().fromBufferAttribute(pa, i));
      o.material = o.material.clone();
      this.bendWings(o.material);
    });
    const box = new THREE.Box3().setFromPoints(pts), span = box.max.x - box.min.x;
    const k = 20 / span; // apertura alare 20 m, come il drago di prima
    const core = pts.filter((v) => Math.abs(v.x) < span * 0.04);
    const bodyY = core.reduce((a, v) => a + v.y, 0) / core.length;
    const head = core.reduce((a, v) => (v.z > a.z ? v : a), core[0]);
    const roots = pts.filter((v) => Math.abs(v.x) > span * 0.09 && Math.abs(v.x) < span * 0.13);
    const rootZ = roots.reduce((a, v) => a + v.z, 0) / roots.length;
    const seat = core.filter((v) => Math.abs(v.z - (rootZ + span * 0.06)) < span * 0.03).reduce((a, v) => Math.max(a, v.y), -1e9);
    this.wingU.uShoulder = { value: span * 0.07 }; this.wingU.uPivotY = { value: bodyY };
    model.scale.setScalar(k); model.position.set(0, -bodyY * k, 0);
    // via il drago semplice (resta solo il cavaliere, che poi sostituisco)
    for (const ch of [...this.root.children]) if (ch !== this.rider) this.root.remove(ch);
    this.root.add(model);
    // testa e bocca: il soffio parte dal muso del modello
    this.head = new THREE.Group(); this.head.position.set(0, (head.y - bodyY) * k, head.z * k - 0.6); this.root.add(this.head);
    this.mouth = new THREE.Vector3(0, -0.3, 0.8);
    this.neckSegs = []; this.tail = []; this.wings = [];
    if (riderSrc) {
      const r = fitted(riderSrc, { height: 3.2 }, -Math.PI / 2);
      for (const ch of [...this.rider.children]) if (ch !== this.cape) this.rider.remove(ch);
      this.rider.remove(this.cape);
      this.rider.position.set(0, (seat - bodyY) * k - 1.35, (rootZ + span * 0.06) * k);
      this.rider.add(r);
    }
    model.traverse((o) => { if (o.isMesh) o.castShadow = true; });
    this.model = model;
    if (this.species) this.tintModel(this.species);
  }

  // le altre specie colorano il modello (Ombravento resta col suo nero naturale)
  tintModel(sp) {
    const c = new THREE.Color(sp.color), m = Math.max(c.r, c.g, c.b, 0.001);
    const tint = sp.id === 'ombravento' || m < 0.2 ? new THREE.Color(1, 1, 1) : c.multiplyScalar(1 / m).lerp(new THREE.Color(1, 1, 1), 0.15).multiplyScalar(2.2);
    this.model.traverse((o) => { if (o.isMesh) o.material.color.copy(tint); });
  }

  bendWings(mat) {
    const u = this.wingU;
    mat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, u);
      const fn = `uniform float uFlap, uTip, uFold, uShoulder, uPivotY;
        vec3 wingBend(vec3 p, out float ang) {
          float side = sign(p.x), t = abs(p.x) - uShoulder;
          ang = 0.;
          if (t <= 0.) return p;
          float span = .5 - uShoulder;
          t *= 1. - .45 * uFold;
          ang = side * (uFlap * smoothstep(0., span * .12, t) + uTip * smoothstep(span * .35, span, t));
          vec2 d = vec2(side * t, p.y - uPivotY);
          d = vec2(d.x * cos(ang) - d.y * sin(ang), d.x * sin(ang) + d.y * cos(ang));
          return vec3(side * uShoulder + d.x, uPivotY + d.y, p.z - uFold * t * .35);
        }`;
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\n' + fn)
        .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
          float wAng; wingBend(position, wAng);
          objectNormal = vec3(objectNormal.x * cos(wAng) - objectNormal.y * sin(wAng), objectNormal.x * sin(wAng) + objectNormal.y * cos(wAng), objectNormal.z);`)
        .replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed = wingBend(transformed, wAng);');
    };
  }

  setSpecies(sp) {
    this.species = sp;
    if (this.model) this.tintModel(sp);
    this.materials.skin.color.set(sp.color);
    this.materials.belly.color.set(sp.color).lerp(new THREE.Color(0x555566), 0.35);
    this.materials.accent.color.set(sp.accent); this.materials.accent.emissive.set(sp.accent);
    this.materials.membrane.color.set(sp.color).lerp(new THREE.Color(0x2a1418), 0.4);
  }

  // s: { flap 0..1, dive 0..1, speed, turn -1..1, pitch -1..1 }
  update(dt, s) {
    this.time += dt;
    const flapRate = 5.5 + s.flap * 3.5;
    this.phase += dt * flapRate * (0.25 + s.flap * 0.75);
    const amp = 0.15 + s.flap * 0.85;
    const fold = s.dive; // 0 = ali aperte, 1 = ali chiuse in picchiata
    {
      const f = Math.sin(this.phase);
      this.wingU.uFlap.value = (f * 0.75 * amp + 0.06) * (1 - fold * 0.5) + fold * 0.15;
      this.wingU.uTip.value = Math.sin(this.phase - 0.7) * 0.35 * amp - fold * 0.1;
      this.wingU.uFold.value = fold;
    }
    for (const w of this.wings) {
      const f = Math.sin(this.phase);
      // la spalla dell'ala specchiata ruota col segno opposto; il gomito è già nello spazio specchiato
      w.shoulder.rotation.z = ((f * 0.95 * amp + 0.12) * (1 - fold * 0.6) + fold * 0.25) * w.side;
      w.shoulder.rotation.y = fold * 0.9 * w.side;
      w.elbow.rotation.z = Math.sin(this.phase - 0.7) * 0.45 * amp - fold * 0.2;
      w.elbow.rotation.y = fold * 1.1;
    }
    // collo e testa seguono la virata
    for (let i = 0; i < this.neckSegs.length; i++) {
      this.neckSegs[i].rotation.y = -s.turn * 0.12;
      this.neckSegs[i].rotation.x = -s.pitch * 0.08 + Math.sin(this.phase) * 0.03;
    }
    // coda ondeggiante
    for (let i = 0; i < this.tail.length; i++) {
      this.tail[i].rotation.y = Math.sin(this.time * 2.2 - i * 0.6) * 0.06 + s.turn * 0.07;
      this.tail[i].rotation.x = Math.sin(this.phase - i * 0.5) * 0.04 * amp + s.pitch * 0.04;
    }
    this.root.position.y = -Math.sin(this.phase) * 0.25 * amp;
    if (this.model) return;
    // mantello al vento
    const p = this.cape.geometry.attributes.position, b = this.capeBase;
    const wind = Math.min(1, s.speed / 120);
    for (let i = 0; i < p.count; i++) {
      const x = b[i * 3], y = b[i * 3 + 1];
      const t = -y / 2.2;
      p.setZ(i, Math.sin(this.time * (10 + wind * 14) + t * 5 + x * 2) * 0.22 * t * (0.4 + wind));
    }
    p.needsUpdate = true;
    this.cape.rotation.x = -0.6 - wind * 0.9;
  }
}

// Rimuove i triangoli dell'ala a +X e ci mette lo specchio di quelli a -X (oltre |x| > cut).
function mirrorGoodWing(geo, cut) {
  const g = geo.index ? geo.toNonIndexed() : geo.clone();
  const names = Object.keys(g.attributes), out = {};
  for (const n of names) out[n] = [];
  const pos = g.attributes.position, tri = pos.count / 3;
  const push = (t, mirror) => {
    const order = mirror ? [0, 2, 1] : [0, 1, 2]; // lo specchio inverte il verso dei triangoli
    for (const k of order) {
      const i = t * 3 + k;
      for (const n of names) {
        const a = g.attributes[n], v = [];
        for (let c = 0; c < a.itemSize; c++) v.push(a.array[i * a.itemSize + c]);
        if (mirror && (n === 'position' || n === 'normal')) v[0] = -v[0];
        out[n].push(...v);
      }
    }
  };
  for (let t = 0; t < tri; t++) {
    const x0 = pos.getX(t * 3), x1 = pos.getX(t * 3 + 1), x2 = pos.getX(t * 3 + 2);
    if (Math.min(x0, x1, x2) > cut) continue;                // ala difettosa: via
    push(t, false);
    if (Math.max(x0, x1, x2) < -cut) push(t, true);          // ala buona: anche riflessa
  }
  const res = new THREE.BufferGeometry();
  for (const n of names) res.setAttribute(n, new THREE.Float32BufferAttribute(out[n], g.attributes[n].itemSize));
  return res;
}
