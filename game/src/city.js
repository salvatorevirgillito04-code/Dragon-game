// Edifici della città di Corvaldo: crescono visivamente a ogni grado (1–20).
import * as THREE from 'three';
import { CITY_BUILDINGS } from './data/progression.js';
import { heightAt } from './terrain.js';
import { swapIn } from './models.js';

// Modelli 3D degli edifici: dimensione base (larghezza o altezza), cresce col grado della città
const MODEL_FIT = { sala: { width: 40 }, stalle: { width: 34 }, fucina: { width: 24 }, mercato: { width: 28 }, torre: { height: 34 }, porto: { width: 34 } };
const ROT = { sala: 0, stalle: 0, fucina: 0, mercato: 0, torre: 0, porto: Math.PI };

const COLORS = { sala: 0x8a5a2b, stalle: 0x5a4a3a, fucina: 0x4a4a4a, mercato: 0x9a6a3a, torre: 0x7a7a70, porto: 0x6a4a2a };

export class City {
  constructor(scene) {
    this.scene = scene; this.meshes = {};
    this.wood = new THREE.MeshLambertMaterial({ color: 0x6a4a2e, flatShading: true });
    this.roof = new THREE.MeshLambertMaterial({ color: 0x3e5a6e, flatShading: true });
    this.gold = new THREE.MeshLambertMaterial({ color: 0xd8b04a, emissive: 0x3a2a00, flatShading: true });
    this.banner = new THREE.MeshLambertMaterial({ color: 0xb3171b, side: THREE.DoubleSide });
  }

  build(grades) {
    for (const b of CITY_BUILDINGS) {
      if (this.meshes[b.id]) this.scene.remove(this.meshes[b.id]);
      const g = this.make(b.id, grades[b.id]);
      // il modello 3D prende il posto dei blocchi (gli stendardi restano); un po' più grande a ogni grado
      const grow = 0.85 + Math.min(20, grades[b.id]) * 0.0125, fit = {};
      for (const k in MODEL_FIT[b.id]) fit[k] = MODEL_FIT[b.id][k] * grow;
      swapIn(g.userData.body, 'b_' + b.id, fit, ROT[b.id]);
      const [x, , z] = b.pos; g.position.set(x, heightAt(x, z), z);
      g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
      this.scene.add(g); this.meshes[b.id] = g;
    }
  }

  make(id, grade) {
    const g = new THREE.Group(), body = new THREE.Group(); g.add(body); g.userData.body = body;
    const mat = new THREE.MeshLambertMaterial({ color: COLORS[id], flatShading: true });
    const floors = 1 + Math.floor(grade / 3);
    const w = id === 'sala' ? 30 : id === 'torre' ? 10 : 18 + grade * 0.6;
    const d = id === 'sala' ? 18 : id === 'torre' ? 10 : 14;
    const fh = id === 'torre' ? 9 : 6;
    for (let f = 0; f < floors; f++) {
      const box = new THREE.Mesh(new THREE.BoxGeometry(w * (1 - f * 0.08), fh, d * (1 - f * 0.08)), mat);
      box.position.y = fh / 2 + f * fh; body.add(box);
    }
    const H = floors * fh;
    const half = Math.max(w, (MODEL_FIT[id].width || 14) * (0.85 + Math.min(20, grade) * 0.0125)) / 2; // stendardi fuori dal modello
    const roof = new THREE.Mesh(new THREE.CylinderGeometry(0.1, w * 0.75, id === 'torre' ? 10 : 7, 4), grade >= 10 ? this.gold : this.roof);
    roof.position.y = H + 3.5; roof.rotation.y = Math.PI / 4; roof.scale.z = d / w; body.add(roof);
    // stendardi: uno ogni 2 gradi
    for (let i = 0; i < Math.floor(grade / 2); i++) {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.25, 10), this.wood);
      const side = i % 2 ? 1 : -1, off = Math.floor(i / 2) * 5;
      pole.position.set(side * (half + 2), 5, -d / 2 + off); g.add(pole);
      const fl = new THREE.Mesh(new THREE.PlaneGeometry(3, 4), this.banner); fl.position.set(side * (half + 2), 8, -d / 2 + off + 1.6); fl.rotation.y = Math.PI / 2; g.add(fl);
    }
    if (id === 'porto') { const dock = new THREE.Mesh(new THREE.BoxGeometry(6, 1, 40 + grade * 3), this.wood); dock.position.set(0, 0.5, 30); body.add(dock); }
    if (id === 'fucina') { const ch = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 2, H + 8), mat); ch.position.set(w / 3, (H + 8) / 2, 0); body.add(ch); }
    if (id === 'stalle') { const perch = new THREE.Mesh(new THREE.BoxGeometry(w + 10, 1.5, 4), this.wood); perch.position.set(0, H + 1, d / 2 + 2); body.add(perch); }
    return g;
  }
}
