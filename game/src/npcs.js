// Abitanti di Corvaldo: camminano tra punti a caso del villaggio, si fermano, ripartono.
// Lontano dal giocatore non vengono animati (e oltre una certa distanza spariscono) per risparmiare il telefono.
import * as THREE from 'three';
import { heightAt, WORLD } from './terrain.js';
import { mulberry32 } from './noise.js';
import { loadAnimated, fitAnimated } from './models.js';

const TYPES = [
  { name: 'npc_woman', h: 3.0, n: 3 }, { name: 'npc_smith', h: 3.35, n: 2 }, { name: 'npc_guard', h: 3.3, n: 3 },
  { name: 'npc_merchant', h: 3.2, n: 2 }, { name: 'npc_boy', h: 2.1, n: 3 }, { name: 'npc_elder', h: 3.0, n: 2 },
];
const WALK = 2.0, SHOW = 260, ANIM = 140, SHADOW = 90;
const lerpAngle = (a, b, k) => { let d = b - a; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; return a + d * k; };

export class Villagers {
  constructor(scene, colliders, quality) {
    this.list = []; this.colliders = colliders;
    const rnd = mulberry32(2024);
    this.rnd = rnd;
    const k = quality === 'bassa' ? 0.5 : 1;
    for (const t of TYPES) for (let i = 0; i < Math.max(1, Math.round(t.n * k)); i++) {
      const v = { type: t, group: new THREE.Group(), pos: this.randomSpot(), yaw: rnd() * 6.28, target: null, wait: rnd() * 4, speed: 0, anim: null };
      v.group.visible = false; scene.add(v.group);
      this.list.push(v);
      loadAnimated(t.name).then((g) => {
        if (!g) return;
        v.group.add(fitAnimated(g.scene, { height: t.h * (0.95 + rnd() * 0.1) }, -Math.PI / 2)); // i modelli Tripo guardano verso +X
        const mixer = new THREE.AnimationMixer(g.scene), acts = {};
        for (const n of ['idle', 'walk']) {
          const c = g.animations.find((a) => a.name.toLowerCase().includes(n)); if (!c) continue;
          acts[n] = mixer.clipAction(c); acts[n].play(); acts[n].setEffectiveWeight(n === 'idle' ? 1 : 0);
          acts[n].time = rnd() * c.duration;
        }
        v.anim = { mixer, ...acts };
      });
    }
  }

  // un punto su terra ferma dentro il villaggio, fuori dagli edifici
  randomSpot() {
    const V = WORLD.village;
    for (let tries = 0; tries < 30; tries++) {
      const a = this.rnd() * 6.283, r = 40 + this.rnd() * 330;
      const x = V.x + Math.cos(a) * r, z = V.z + Math.sin(a) * r, y = heightAt(x, z);
      if (y < 4) continue;
      if (this.colliders.some((c) => Math.hypot(x - c.x, z - c.z) < c.r + 3)) continue;
      return new THREE.Vector3(x, y, z);
    }
    return new THREE.Vector3(V.x, heightAt(V.x, V.z), V.z);
  }

  update(dt, player) {
    for (const v of this.list) {
      const d = v.pos.distanceTo(player);
      v.group.visible = d < SHOW && !!v.anim;
      if (!v.group.visible) continue;
      // l'ombra solo da vicino: da lontano è un puntino e costa un secondo disegno
      const sh = d < SHADOW;
      if (v.shadow !== sh) { v.shadow = sh; v.group.traverse((o) => { if (o.isMesh) o.castShadow = sh; }); }
      if (v.wait > 0) {
        v.wait -= dt; v.speed = Math.max(0, v.speed - dt * 4);
        if (v.wait <= 0) { const p = v.pos; const a = this.rnd() * 6.283, r = 25 + this.rnd() * 60; v.target = new THREE.Vector3(p.x + Math.cos(a) * r, 0, p.z + Math.sin(a) * r); }
      } else if (v.target) {
        const dx = v.target.x - v.pos.x, dz = v.target.z - v.pos.z, dd = Math.hypot(dx, dz);
        v.speed = Math.min(WALK, v.speed + dt * 3);
        v.yaw = lerpAngle(v.yaw, Math.atan2(dx, dz), Math.min(1, dt * 4));
        const nx = v.pos.x + Math.sin(v.yaw) * v.speed * dt, nz = v.pos.z + Math.cos(v.yaw) * v.speed * dt;
        const blocked = heightAt(nx, nz) < 4 || Math.hypot(nx - WORLD.village.x, nz - WORLD.village.z) > 400;
        if (dd < 1.5 || blocked) { v.target = null; v.wait = 2 + this.rnd() * 6; }
        else { v.pos.x = nx; v.pos.z = nz; }
      }
      // non attraversa case e persone
      for (const c of this.colliders) {
        const ex = v.pos.x - c.x, ez = v.pos.z - c.z, e = Math.hypot(ex, ez), m = c.r + 1;
        if (e < m && e > 0.001) { v.pos.x = c.x + ex / e * m; v.pos.z = c.z + ez / e * m; }
      }
      const pd = Math.hypot(v.pos.x - player.x, v.pos.z - player.z);
      if (pd < 2.5 && pd > 0.001) { v.pos.x = player.x + (v.pos.x - player.x) / pd * 2.5; v.pos.z = player.z + (v.pos.z - player.z) / pd * 2.5; }
      v.pos.y = heightAt(v.pos.x, v.pos.z);
      v.group.position.copy(v.pos); v.group.rotation.y = v.yaw;
      if (v.anim && d < ANIM) {
        const w = Math.min(1, v.speed / WALK);
        v.anim.walk?.setEffectiveWeight(w); v.anim.idle?.setEffectiveWeight(1 - w); if (v.anim.walk) v.anim.walk.timeScale = Math.max(0.5, v.speed / WALK);
        v.anim.mixer.update(dt);
      }
    }
  }
}
