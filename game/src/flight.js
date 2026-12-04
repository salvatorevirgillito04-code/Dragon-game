// Modello di volo arcade: velocità di crociera, picchiata che accelera, salita che rallenta,
// scatto (stamina), colpo d'ala verso l'alto, avvitamento schivata, collisioni con terreno, acqua e isole.
import * as THREE from 'three';
import { heightAt, WORLD } from './terrain.js';
import { FLOATING_ISLANDS, ISLAND_TOP, islandBottom } from './data/layout.js';

const UP = new THREE.Vector3(0, 1, 0);

export class Flight {
  constructor() {
    this.pos = new THREE.Vector3(WORLD.village.x + 40, 120, WORLD.village.z - 260);
    this.yaw = Math.PI * 0.85; this.pitch = 0; this.roll = 0;
    this.speed = 50; this.vy = 0;
    this.stamina = 100; this.hp = 100;
    this.rollT = 0; this.rollDir = 0; this.upCd = 0;
    this.forward = new THREE.Vector3(); this.right = new THREE.Vector3();
    this.flap = 0.5; this.dive = 0; this.turn = 0; this.pitchIn = 0;
    this.events = []; // 'splash', 'impact', 'flap', 'skim'
    this.skimming = false;
    this.bounds = 4600;
  }

  update(dt, a, stats) {
    this.events.length = 0;
    const cruise = 52 * stats.speed, boostV = 115 * stats.speed, maxV = 195 * stats.speed;
    // Orientamento
    const sf = Math.min(1, this.speed / 90);
    this.pitchIn += (a.pitch - this.pitchIn) * Math.min(1, dt * 8);
    this.turn += (a.yaw - this.turn) * Math.min(1, dt * 6);
    this.pitch += this.pitchIn * 1.25 * dt;
    this.pitch = THREE.MathUtils.clamp(this.pitch, -1.35, 1.25);
    if (Math.abs(a.pitch) < 0.05) this.pitch *= 1 - dt * 0.35; // ritorno dolce in piano
    this.yaw -= this.turn * (0.85 + 0.5 * sf) * dt;
    const bank = THREE.MathUtils.clamp(this.turn * 0.85, -1.2, 1.2);
    this.roll += (bank - this.roll) * Math.min(1, dt * 5);

    this.forward.set(Math.sin(this.yaw) * Math.cos(this.pitch), Math.sin(this.pitch), Math.cos(this.yaw) * Math.cos(this.pitch));
    this.right.set(-Math.cos(this.yaw), 0, Math.sin(this.yaw)); // destra sullo schermo

    // Velocità
    const g = 24;
    this.speed -= Math.sin(this.pitch) * g * dt;
    const boosting = a.boost && this.stamina > 1;
    let target = cruise;
    if (boosting) target = boostV;
    if (a.brake) target = 22;
    const k = boosting ? 1.4 : a.brake ? 1.2 : (this.speed > cruise ? 0.18 : 0.6);
    this.speed += (target - this.speed) * k * dt;
    this.speed = THREE.MathUtils.clamp(this.speed, 14, maxV);

    if (boosting) this.stamina = Math.max(0, this.stamina - 24 * dt);
    else this.stamina = Math.min(stats.stamina, this.stamina + 14 * dt);

    // Colpo d'ala verso l'alto
    this.upCd -= dt;
    if (a.up && this.upCd <= 0 && this.stamina > 8) {
      this.vy += 26; this.stamina -= 8; this.upCd = 0.55; this.events.push('bigflap');
    }
    this.vy *= Math.exp(-dt * 2.2);

    // Avvitamento (schivata)
    if (this.rollT > 0) {
      this.rollT -= dt;
      this.pos.addScaledVector(this.right, this.rollDir * 32 * dt);
    }

    // Animazione: battito più forte quando lento o in salita, ali chiuse in picchiata
    const climb = Math.max(0, Math.sin(this.pitch));
    this.flap = THREE.MathUtils.clamp((cruise - this.speed) / 25 + climb * 1.3 + (boosting ? 0.6 : 0) + (a.up ? 0.5 : 0) + 0.15, 0.08, 1);
    this.dive = THREE.MathUtils.clamp((-this.pitch - 0.3) * 1.6, 0, 1) * (this.speed > 60 ? 1 : 0.4);
    if (boosting && this.pitch < 0.1) this.dive = Math.max(this.dive, 0.35);

    // Movimento
    this.pos.addScaledVector(this.forward, this.speed * dt);
    this.pos.y += this.vy * dt;

    // Collisioni
    const ground = heightAt(this.pos.x, this.pos.z);
    const floor = Math.max(ground, WORLD.water);
    const clearance = 2.6;
    this.skimming = false;
    if (this.pos.y < floor + clearance) {
      if (ground < WORLD.water) {
        // sull'acqua: si rimbalza leggermente e si schizza
        this.pos.y = WORLD.water + clearance;
        if (this.pitch < 0) this.pitch *= 0.5;
        this.speed *= 1 - dt * 0.4; this.events.push('splash');
      } else {
        const impact = this.speed * Math.max(0, -Math.sin(this.pitch)) ;
        if (impact > 18) { this.hp -= impact * 0.35; this.events.push('impact'); this.speed *= 0.6; }
        this.pos.y = floor + clearance; this.pitch = Math.max(this.pitch, 0.15);
      }
    } else if (ground < WORLD.water && this.pos.y < WORLD.water + 9 && this.speed > 40) {
      this.skimming = true; this.events.push('skim');
    }
    for (const isl of FLOATING_ISLANDS) {
      const dx = this.pos.x - isl.x, dz = this.pos.z - isl.z, d = Math.hypot(dx, dz);
      const top = isl.y + ISLAND_TOP - 2, bot = islandBottom(isl);
      if (d > isl.r + 4 || this.pos.y > top + clearance + 1 || this.pos.y < bot) continue;
      // il cono si restringe verso il basso
      const rAt = this.pos.y >= isl.y - 2 ? isl.r + 3 : isl.r * Math.max(0, (this.pos.y - bot) / (isl.y - bot)) + 3;
      if (d > rAt) continue;
      if (this.pos.y > top - 3) { this.pos.y = top + clearance; this.pitch = Math.max(this.pitch, 0); }
      else {
        const push = (rAt - d) + 0.5; this.pos.x += (dx / (d || 1)) * push; this.pos.z += (dz / (d || 1)) * push;
        if (this.speed > 70) { this.hp -= 8; this.events.push('impact'); this.speed *= 0.7; }
      }
    }
    if (this.pos.y > 1700) { this.pos.y = 1700; this.pitch = Math.min(this.pitch, 0); }

    // Confini: le correnti riportano verso l'arcipelago
    const r = Math.hypot(this.pos.x, this.pos.z);
    this.outOfBounds = r > this.bounds;
    if (this.outOfBounds) {
      const toC = Math.atan2(-this.pos.x, -this.pos.z);
      let d = toC - this.yaw; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2;
      this.yaw += d * dt * 1.2;
    }
    this.hp = Math.min(stats.hp, this.hp + dt * 2);
  }

  barrelRoll(dir) {
    if (this.rollT > 0 || this.stamina < 12) return false;
    this.rollT = 0.7; this.rollDir = dir; this.stamina -= 12; return true;
  }

  applyTo(obj) {
    const rollExtra = this.rollT > 0 ? this.rollDir * (1 - this.rollT / 0.7) * Math.PI * 2 : 0;
    obj.position.copy(this.pos);
    obj.rotation.set(-this.pitch, this.yaw, this.roll + rollExtra, 'YXZ');
  }
}

export class ChaseCamera {
  constructor(camera) { this.cam = camera; this.pos = new THREE.Vector3(); this.look = new THREE.Vector3(); this.init = false; this.shake = 0; }
  update(dt, f) {
    const sf = THREE.MathUtils.clamp((f.speed - 40) / 120, 0, 1);
    const back = new THREE.Vector3(Math.sin(f.yaw), 0, Math.cos(f.yaw));
    const dist = 17 + sf * 7;
    const desired = f.pos.clone().addScaledVector(back, -dist * Math.cos(f.pitch * 0.6)).add(new THREE.Vector3(0, 7.5 - Math.sin(f.pitch) * dist * 0.55, 0));
    const ground = Math.max(heightAt(desired.x, desired.z), WORLD.water) + 2;
    if (desired.y < ground) desired.y = ground;
    const lookAt = f.pos.clone().addScaledVector(f.forward, 22).add(new THREE.Vector3(0, 0.5, 0));
    if (!this.init) { this.pos.copy(desired); this.look.copy(lookAt); this.init = true; }
    const k = 1 - Math.exp(-dt * 7);
    this.pos.lerp(desired, k); this.look.lerp(lookAt, 1 - Math.exp(-dt * 10));
    this.cam.position.copy(this.pos);
    if (this.shake > 0) { this.shake -= dt; this.cam.position.add(new THREE.Vector3((Math.random() - 0.5), (Math.random() - 0.5), 0).multiplyScalar(this.shake * 2)); }
    this.cam.up.copy(UP);
    this.cam.lookAt(this.look);
    this.cam.rotateZ(f.roll * 0.18);
    const fov = 66 + sf * 24;
    if (Math.abs(this.cam.fov - fov) > 0.05) { this.cam.fov += (fov - this.cam.fov) * Math.min(1, dt * 3); this.cam.updateProjectionMatrix(); }
    return sf;
  }
}
