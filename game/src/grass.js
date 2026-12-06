// Erba 3D vicino al giocatore: ciuffi di fili curvi che ondeggiano col vento.
// Il terreno attorno è diviso in celle; quando il giocatore si sposta, le celle lontane
// vengono riposizionate davanti (poche per fotogramma, per non scattare).
import * as THREE from 'three';
import { heightAt, normalAt, WORLD, riverX } from './terrain.js';
import { mulberry32 } from './noise.js';

const CELL = 10;

function tuftGeometry() {
  // 6 fili curvi a 2 segmenti (24 triangoli per ciuffo), colore dal verde scuro alla base al chiaro in punta
  const pos = [], col = [], idx = [];
  const r = mulberry32(5);
  const base = new THREE.Color(0.05, 0.11, 0.04), tip = new THREE.Color(0.22, 0.34, 0.13);
  for (let b = 0; b < 6; b++) {
    const a = r() * Math.PI * 2, h = 0.45 + r() * 0.45, w = 0.05 + r() * 0.03, lean = 0.15 + r() * 0.3;
    const ox = (r() - 0.5) * 0.5, oz = (r() - 0.5) * 0.5;
    const dx = Math.cos(a), dz = Math.sin(a), px = -dz, pz = dx;
    const start = pos.length / 3;
    for (let s = 0; s <= 2; s++) {
      const t = s / 2, ww = w * (1 - t * 0.85), bend = lean * t * t;
      for (const side of [-1, 1]) {
        pos.push(ox + px * ww * side + dx * bend, h * t, oz + pz * ww * side + dz * bend);
        const c = base.clone().lerp(tip, t); col.push(c.r, c.g, c.b);
      }
    }
    for (let s = 0; s < 2; s++) { const i = start + s * 2; idx.push(i, i + 1, i + 2, i + 1, i + 3, i + 2); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(new Array(pos.length).fill(0).map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  g.setIndex(idx);
  return g;
}

// Dove cresce l'erba (stesse regole del colore del terreno)
function grassy(x, z, y) {
  if (y < 3.5 || y > 300) return false;
  if (Math.hypot(x - WORLD.volcano.x, z - WORLD.volcano.z) < WORLD.volcano.r * 0.85) return false;
  if (z > WORLD.riverStart && Math.abs(x - riverX(z)) < 75 && y < 20) return false;
  return normalAt(x, z, 3)[1] > 0.82;
}

export class Grass {
  constructor(scene, quality) {
    this.radius = quality === 'alta' ? 5 : quality === 'media' ? 3 : 0;
    this.enabled = this.radius > 0;
    if (!this.enabled) return;
    this.per = quality === 'alta' ? 42 : 34;
    const side = this.radius * 2 + 1;
    this.cells = new Map(); this.free = [];
    for (let i = 0; i < side * side; i++) this.free.push(i);
    const count = side * side * this.per;
    this.mat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
    this.uTime = { value: 0 }; this.uCenter = { value: new THREE.Vector3() };
    const R = this.radius * CELL;
    this.mat.onBeforeCompile = (sh) => {
      sh.uniforms.uTime = this.uTime; sh.uniforms.uCenter = this.uCenter;
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nuniform float uTime; uniform vec3 uCenter;')
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          vec4 wp0 = instanceMatrix * vec4(0., 0., 0., 1.);
          float fade = 1. - smoothstep(${(R * 0.7).toFixed(1)}, ${(R * 0.98).toFixed(1)}, distance(wp0.xz, uCenter.xz));
          transformed *= fade;
          float k = transformed.y * transformed.y;
          float w = sin(uTime * 1.7 + wp0.x * 0.07 + wp0.z * 0.05) * 0.5 + sin(uTime * 3.1 + wp0.x * 0.3) * 0.15;
          transformed.x += w * k * 0.35; transformed.z += w * k * 0.2;`);
      // luce morbida: i fili prendono la luce dall'alto, non dalla loro faccia
      sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize((viewMatrix * vec4(0., 1., 0., 0.)).xyz);');
    };
    this.mesh = new THREE.InstancedMesh(tuftGeometry(), this.mat, count);
    this.mesh.frustumCulled = false; this.mesh.receiveShadow = true;
    const zero = new THREE.Matrix4().makeScale(0, 0, 0);
    for (let i = 0; i < count; i++) this.mesh.setMatrixAt(i, zero);
    this.mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(count * 3).fill(1), 3);
    scene.add(this.mesh);
    this.m = new THREE.Matrix4(); this.q = new THREE.Quaternion(); this.s = new THREE.Vector3(); this.p = new THREE.Vector3();
    this.up = new THREE.Vector3(0, 1, 0); this.c = new THREE.Color();
  }

  fillCell(slot, cx, cz) {
    const r = mulberry32((cx * 73856093) ^ (cz * 19349663));
    const base = slot * this.per;
    for (let i = 0; i < this.per; i++) {
      const x = (cx + r()) * CELL, z = (cz + r()) * CELL, y = heightAt(x, z);
      const ok = grassy(x, z, y);
      const sc = ok ? 0.8 + r() * 0.9 : 0;
      this.q.setFromAxisAngle(this.up, r() * 6.283);
      this.m.compose(this.p.set(x, y - 0.05, z), this.q, this.s.set(sc * (0.9 + r() * 0.3), sc, sc * (0.9 + r() * 0.3)));
      this.mesh.setMatrixAt(base + i, this.m);
      // un po' di varietà: verde più scuro nei boschi, più dorato nei prati alti
      const v = r();
      this.c.setRGB(0.8 + v * 0.35, 0.85 + v * 0.25, 0.85 + (x < 300 ? -0.15 : 0.05));
      this.mesh.setColorAt(base + i, this.c);
    }
    this.mesh.instanceMatrix.addUpdateRange(base * 16, this.per * 16);
    this.mesh.instanceColor.addUpdateRange(base * 3, this.per * 3);
    this.mesh.instanceMatrix.needsUpdate = true; this.mesh.instanceColor.needsUpdate = true;
  }

  update(dt, center, t) {
    if (!this.enabled) return;
    this.uTime.value = t; this.uCenter.value.copy(center);
    // in alto non serve: si nasconde
    const above = center.y - Math.max(heightAt(center.x, center.z), WORLD.water);
    this.mesh.visible = above < 70;
    if (!this.mesh.visible) return;
    const ccx = Math.floor(center.x / CELL), ccz = Math.floor(center.z / CELL), R = this.radius;
    for (const [key, cell] of this.cells) {
      if (Math.abs(cell.cx - ccx) > R || Math.abs(cell.cz - ccz) > R) { this.cells.delete(key); this.free.push(cell.slot); }
    }
    // riempie prima le celle più vicine, al massimo 6 per fotogramma
    let budget = 6;
    for (let ring = 0; ring <= R && budget > 0; ring++) {
      for (let dx = -ring; dx <= ring && budget > 0; dx++) for (let dz = -ring; dz <= ring && budget > 0; dz++) {
        if (Math.max(Math.abs(dx), Math.abs(dz)) !== ring) continue;
        const cx = ccx + dx, cz = ccz + dz, key = cx + ',' + cz;
        if (this.cells.has(key) || !this.free.length) continue;
        const slot = this.free.pop(); this.cells.set(key, { cx, cz, slot });
        this.fillCell(slot, cx, cz); budget--;
      }
    }
  }
}
