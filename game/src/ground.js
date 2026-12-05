// A piedi: il cavaliere scende dal drago, cammina o corre per la città e il drago lo segue.
// Fasi: 'fly' (in volo, gestito da Flight) → 'landing' (il drago si posa) → 'walk' → di nuovo 'fly' quando si risale.
import * as THREE from 'three';
import { heightAt, WORLD } from './terrain.js';
import { FLOATING_ISLANDS } from './data/layout.js';
import { loadAnimated, fitAnimated } from './models.js';

const WALK = 5.5, RUN = 15, PET_RUN = 17;
const MOUNT_DIST = 14;   // distanza per risalire in sella
const RIDER_H = 3.2, PET_LEN = 17;
const tmpV = new THREE.Vector3();

const lerpAngle = (a, b, k) => { let d = b - a; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; return a + d * k; };

export class Ground {
  constructor(scene, colliders = []) {
    this.phase = 'fly';
    this.colliders = colliders;
    this.pos = new THREE.Vector3(); this.yaw = 0; this.speed = 0;
    this.camYaw = 0; this.camPitch = 0.32; this.mouseIdle = 9;
    this.petPos = new THREE.Vector3(); this.petYaw = 0; this.petSpeed = 0; this.calling = false;
    this.landT = 0; this.landFrom = new THREE.Vector3(); this.landTo = new THREE.Vector3();
    this.hint = '';
    this.cam = { pos: new THREE.Vector3(), look: new THREE.Vector3(), init: false };

    // segnaposto finché i modelli animati non sono caricati
    this.rider = new THREE.Group(); this.rider.visible = false; scene.add(this.rider);
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.55, 1.9, 4, 10), new THREE.MeshLambertMaterial({ color: 0x7a4a2a }));
    body.position.y = 1.5; body.castShadow = true; this.rider.add(body);
    this.pet = new THREE.Group(); this.pet.visible = false; scene.add(this.pet);
    const pb = new THREE.Mesh(new THREE.CapsuleGeometry(2.2, 12, 4, 10), new THREE.MeshLambertMaterial({ color: 0x222222 }));
    pb.rotation.x = Math.PI / 2; pb.position.y = 4; pb.castShadow = true; this.pet.add(pb);

    this.riderAnim = null; this.petAnim = null;
    loadAnimated('rider_walk').then((g) => {
      if (!g) return;
      this.rider.clear(); this.rider.add(fitAnimated(g.scene, { height: RIDER_H }));
      this.riderAnim = makeActions(g.scene, g.animations, ['idle', 'walk', 'run']);
    });
    loadAnimated('dragon_walk').then((g) => {
      if (!g) return;
      this.pet.clear(); this.pet.add(fitAnimated(g.scene, { length: PET_LEN }));
      this.petAnim = makeActions(g.scene, g.animations, ['walk']);
    });
  }

  get walking() { return this.phase === 'walk'; }
  get busy() { return this.phase !== 'fly'; }

  // Perché non si può scendere qui (null = si può)
  landBlock(flight) {
    const p = flight.pos;
    for (const isl of FLOATING_ISLANDS) if (Math.hypot(p.x - isl.x, p.z - isl.z) < isl.r + 10 && p.y > isl.y - 80) return 'Sotto di te c\'è un\'isola volante: scendi sulla terraferma.';
    if (p.y > WORLD.cloudSea) return 'Sei sopra le nubi: scendi di quota per atterrare.';
    if (heightAt(p.x, p.z) < WORLD.water + 1.5) return 'Qui c\'è solo acqua: cerca la terraferma.';
    return null;
  }

  // Il drago si posa a terra davanti a sé, poi il cavaliere scende
  startLanding(flight) {
    const ahead = flight.pos.clone();
    ahead.x += Math.sin(flight.yaw) * 25; ahead.z += Math.cos(flight.yaw) * 25;
    if (heightAt(ahead.x, ahead.z) < WORLD.water + 1.5) ahead.copy(flight.pos);
    ahead.y = heightAt(ahead.x, ahead.z);
    this.landFrom.copy(flight.pos); this.landTo.copy(ahead);
    this.landDur = THREE.MathUtils.clamp((flight.pos.y - ahead.y) / 45, 1.1, 4);
    this.landT = 0; this.phase = 'landing';
  }

  // Aggiorna l'atterraggio: muove il drago in volo (Flight) verso il punto di posa
  updateLanding(dt, flight) {
    this.landT += dt;
    const k = Math.min(1, this.landT / this.landDur), e = k * k * (3 - 2 * k);
    flight.pos.lerpVectors(this.landFrom, this.landTo, e);
    flight.pos.y += (1 - e) * 4 + 4.5 * e; // si ferma all'altezza delle zampe
    flight.pitch += (0.25 - flight.pitch) * Math.min(1, dt * 3);
    flight.roll *= 1 - Math.min(1, dt * 4);
    flight.speed = THREE.MathUtils.lerp(flight.speed, 12, Math.min(1, dt * 2));
    flight.flap = 1; flight.dive = 0;
    if (k >= 1) this.dismount(flight);
  }

  dismount(flight) {
    this.phase = 'walk';
    this.petPos.copy(this.landTo); this.petYaw = flight.yaw; this.petSpeed = 0; this.calling = false;
    // il cavaliere scende sul fianco sinistro del drago
    const side = new THREE.Vector3(Math.cos(flight.yaw), 0, -Math.sin(flight.yaw));
    this.pos.copy(this.petPos).addScaledVector(side, 10);
    if (heightAt(this.pos.x, this.pos.z) < WORLD.water + 0.5) this.pos.copy(this.petPos).addScaledVector(side, -10);
    this.pos.y = heightAt(this.pos.x, this.pos.z);
    this.yaw = flight.yaw; this.camYaw = flight.yaw; this.speed = 0;
    this.rider.visible = true; this.pet.visible = true;
    this.cam.init = false;
  }

  // Risale in sella (se il drago è lontano, lo chiama)
  tryMount() {
    if (this.petPos.distanceTo(this.pos) <= MOUNT_DIST) return true;
    this.calling = true; return false;
  }

  mount(flight) {
    this.phase = 'fly'; this.hint = ''; this.calling = false;
    this.rider.visible = false; this.pet.visible = false;
    flight.pos.copy(this.petPos); flight.pos.y = Math.max(flight.pos.y, WORLD.water) + 6;
    flight.yaw = this.petYaw; flight.pitch = 0.4; flight.roll = 0; flight.speed = 38; flight.vy = 22; flight.turn = 0; flight.pitchIn = 0;
  }

  // Movimento a piedi. `mv` = { x, y, run, lookX, lookY } dall'input.
  update(dt, mv, flight) {
    this.hint = '';
    // telecamera: il mouse la gira, altrimenti torna dolcemente alle spalle del cavaliere
    this.camYaw -= mv.lookX; this.camPitch = THREE.MathUtils.clamp(this.camPitch + mv.lookY, 0.05, 0.95);
    this.mouseIdle = Math.abs(mv.lookX) + Math.abs(mv.lookY) > 0.0005 ? 0 : this.mouseIdle + dt;

    const len = Math.min(1, Math.hypot(mv.x, mv.y));
    const target = len < 0.08 ? 0 : (mv.run ? RUN : WALK) * Math.max(len, mv.run ? 1 : 0.5);
    this.speed += (target - this.speed) * Math.min(1, dt * 8);
    if (len >= 0.08) {
      const fx = Math.sin(this.camYaw), fz = Math.cos(this.camYaw);
      // destra sullo schermo = (-cos, 0, sin) dello yaw della telecamera
      const wx = fx * mv.y - Math.cos(this.camYaw) * mv.x, wz = fz * mv.y + Math.sin(this.camYaw) * mv.x;
      this.yaw = lerpAngle(this.yaw, Math.atan2(wx, wz), Math.min(1, dt * 10));
      if (this.mouseIdle > 1.2) this.camYaw = lerpAngle(this.camYaw, this.yaw, Math.min(1, dt * 1.2 * len));
    }
    if (this.speed > 0.05) {
      const nx = this.pos.x + Math.sin(this.yaw) * this.speed * dt, nz = this.pos.z + Math.cos(this.yaw) * this.speed * dt;
      const h0 = heightAt(this.pos.x, this.pos.z), h1 = heightAt(nx, nz);
      // niente acqua profonda e niente pareti troppo ripide
      if (h1 > WORLD.water + 0.4 && (h1 - h0) / Math.max(0.01, this.speed * dt) < 1.6) { this.pos.x = nx; this.pos.z = nz; }
      else this.speed *= 0.5;
    }
    this.push(this.pos, 1.2);
    this.pos.y = heightAt(this.pos.x, this.pos.z);

    // il drago cammina al fianco destro del cavaliere, un po' avanti (così la telecamera vede entrambi)
    const rx = -Math.cos(this.yaw), rz = Math.sin(this.yaw), fx2 = Math.sin(this.yaw), fz2 = Math.cos(this.yaw);
    const side = this.calling ? 5 : 11, ahead = this.calling ? 0 : 3;
    const tx = this.pos.x + rx * side + fx2 * ahead, tz = this.pos.z + rz * side + fz2 * ahead;
    const toT = tmpV.set(tx - this.petPos.x, 0, tz - this.petPos.z);
    const d = toT.length();
    let pv = 0;
    if (d > 2.5) pv = Math.min(PET_RUN, d * 1.4 + (this.calling ? 8 : 0));
    this.petSpeed += (pv - this.petSpeed) * Math.min(1, dt * 3);
    if (this.petSpeed > 0.3 && d > 0.5) this.petYaw = lerpAngle(this.petYaw, Math.atan2(toT.x, toT.z), Math.min(1, dt * 4));
    else this.petYaw = lerpAngle(this.petYaw, this.yaw, Math.min(1, dt * 1.5));
    if (this.petSpeed > 0.1) {
      const step = Math.min(this.petSpeed * dt, d);
      this.petPos.x += Math.sin(this.petYaw) * step;
      this.petPos.z += Math.cos(this.petYaw) * step;
    }
    this.push(this.petPos, 5);
    this.petPos.y = Math.max(heightAt(this.petPos.x, this.petPos.z), WORLD.water - 1);
    // non sovrapporsi al cavaliere
    const ox = this.petPos.x - this.pos.x, oz = this.petPos.z - this.pos.z, od = Math.hypot(ox, oz);
    if (od < 4.5 && od > 0.01) { this.petPos.x = this.pos.x + ox / od * 4.5; this.petPos.z = this.pos.z + oz / od * 4.5; }

    const near = this.petPos.distanceTo(this.pos) <= MOUNT_DIST;
    this.hint = near ? 'Premi SALI (G) per montare in sella' : this.calling ? 'Il tuo drago sta arrivando…' : '';

    // aggiorna modelli e animazioni
    this.rider.position.copy(this.pos); this.rider.rotation.y = this.yaw;
    this.pet.position.copy(this.petPos); this.pet.rotation.y = this.petYaw;
    if (this.riderAnim) {
      const r = this.riderAnim, s = this.speed;
      const wRun = THREE.MathUtils.clamp((s - WALK) / (RUN - WALK), 0, 1), wWalk = THREE.MathUtils.clamp(s / WALK, 0, 1) * (1 - wRun);
      r.set({ idle: 1 - Math.max(wWalk, wRun), walk: wWalk, run: wRun });
      if (r.walk) r.walk.timeScale = THREE.MathUtils.clamp(s / WALK, 0.6, 1.4);
      if (r.run) r.run.timeScale = THREE.MathUtils.clamp(s / RUN, 0.7, 1.2);
      r.mixer.update(dt);
    }
    if (this.petAnim) {
      const p = this.petAnim, w = THREE.MathUtils.clamp(this.petSpeed / 3, 0, 1);
      p.set({ walk: w });
      if (p.walk) p.walk.timeScale = THREE.MathUtils.clamp(this.petSpeed / 8, 0.5, 2.2);
      p.mixer.update(dt);
    }

    // la posizione "del giocatore" per HUD, missioni e sole
    flight.pos.copy(this.pos); flight.pos.y += 2;
    flight.speed = this.speed; flight.yaw = this.yaw; flight.pitch = 0; flight.roll = 0;
    flight.forward.set(Math.sin(this.yaw), 0, Math.cos(this.yaw));
  }

  // spinge fuori dagli edifici (cerchi)
  push(p, rad) {
    for (const c of this.colliders) {
      const dx = p.x - c.x, dz = p.z - c.z, d = Math.hypot(dx, dz), m = c.r + rad;
      if (d < m && d > 0.001) { p.x = c.x + dx / d * m; p.z = c.z + dz / d * m; }
    }
  }

  updateCamera(dt, camera) {
    const dist = 15, f = new THREE.Vector3(Math.sin(this.camYaw), 0, Math.cos(this.camYaw));
    const desired = this.pos.clone().addScaledVector(f, -dist * Math.cos(this.camPitch)).add(new THREE.Vector3(-Math.cos(this.camYaw) * 3, 0, Math.sin(this.camYaw) * 3)).add(new THREE.Vector3(0, 2.6 + dist * Math.sin(this.camPitch), 0));
    // la telecamera non entra nel corpo del drago
    const px = desired.x - this.petPos.x, pz = desired.z - this.petPos.z, pd = Math.hypot(px, pz);
    if (pd < 11 && pd > 0.01) { desired.x = this.petPos.x + px / pd * 11; desired.z = this.petPos.z + pz / pd * 11; }
    const gh = Math.max(heightAt(desired.x, desired.z), WORLD.water) + 1.2;
    if (desired.y < gh) desired.y = gh;
    // guarda un po' verso il drago, così restano in campo entrambi
    const look = this.pos.clone().add(new THREE.Vector3(-Math.cos(this.camYaw) * 3, 2.6, Math.sin(this.camYaw) * 3));
    const c = this.cam;
    if (!c.init) { c.pos.copy(camera.position); c.look.copy(look); c.init = true; }
    c.pos.lerp(desired, 1 - Math.exp(-dt * 6)); c.look.lerp(look, 1 - Math.exp(-dt * 12));
    camera.position.copy(c.pos); camera.up.set(0, 1, 0); camera.lookAt(c.look);
    if (Math.abs(camera.fov - 62) > 0.05) { camera.fov += (62 - camera.fov) * Math.min(1, dt * 3); camera.updateProjectionMatrix(); }
  }
}

// Associa le clip ai nomi (per parola chiave, altrimenti in ordine) e prepara il mixer
function makeActions(root, clips, names) {
  const mixer = new THREE.AnimationMixer(root);
  const out = { mixer };
  names.forEach((n, i) => {
    const clip = clips.find((c) => c.name.toLowerCase().includes(n)) || clips[i];
    if (!clip) return;
    const a = mixer.clipAction(clip); a.play(); a.setEffectiveWeight(0); out[n] = a;
  });
  out.set = (w) => { for (const k in w) out[k]?.setEffectiveWeight(w[k]); };
  return out;
}
