// Funzione d'altezza analitica del mondo di Vaelmar (unità = metri).
// Usata sia per costruire la mesh sia per collisioni, missioni e minimappa.
import { createNoise2D, fbm, ridged, smoothstep, lerp } from './noise.js';

export const WORLD = {
  size: 8000,          // lato della mappa giocabile
  water: 0,            // livello del mare e del lago
  cloudSea: 950,       // quota del "mare di nubi"
  village: { x: -2300, z: 2050, h: 22, r: 520 },
  lake: { x: 1500, z: -150, r: 1250 },
  volcano: { x: 2750, z: 2900, r: 1000 },
  riverStart: -2300,
  riverEnd: 3700,
};

const n1 = createNoise2D(1337);
const n2 = createNoise2D(4242);
const n3 = createNoise2D(777);

export function riverX(z) {
  return -700 + 320 * Math.sin(z / 650) + 120 * Math.sin(z / 230 + 1.3);
}

export function region(x, z) {
  const dl = Math.hypot(x - WORLD.lake.x, z - WORLD.lake.z);
  const dv = Math.hypot(x - WORLD.volcano.x, z - WORLD.volcano.z);
  const dvil = Math.hypot(x - WORLD.village.x, z - WORLD.village.z);
  if (dvil < 900) return 'Corvaldo';
  if (dv < 1200) return 'Mare di Cenere';
  if (z < -2000) return 'Picchi di Gelo';
  if (dl < 1500) return 'Specchio di Nebbia';
  if (x < 300) return 'Selvafonda';
  return 'Brughiere di Vento';
}

export function heightAt(x, z) {
  // Massa continentale ellittica, mossa dal rumore
  const ex = x / 3700, ez = z / 3500;
  let d = Math.sqrt(ex * ex + ez * ez) + fbm(n2, x * 0.0004, z * 0.0004, 3) * 0.18;
  let continent = smoothstep(1.02, 0.86, d);
  // Lo stretto che separa l'isola vulcanica
  const dv = Math.hypot(x - WORLD.volcano.x, z - WORLD.volcano.z);
  continent *= 1 - smoothstep(1500, 950, dv) * 0.95;

  const hills = fbm(n1, x * 0.0009, z * 0.0009, 5);
  let h = continent * (28 + (hills * 0.5 + 0.5) * 140) - (1 - continent) * 45;

  // Picchi di Gelo a nord
  const m = smoothstep(-1500, -2700, z) * continent;
  if (m > 0) h += ridged(n3, x * 0.0011, z * 0.0011, 5) * 900 * m + 80 * m;

  // Colline più aspre a est
  const east = smoothstep(200, 1800, x) * continent * (1 - m);
  h += ridged(n1, x * 0.0016 + 9, z * 0.0016, 4) * 120 * east;

  // Lago (Specchio di Nebbia)
  const dl = Math.hypot(x - WORLD.lake.x, z - WORLD.lake.z) + n2(x * 0.002, z * 0.002) * 120;
  const lk = smoothstep(WORLD.lake.r, WORLD.lake.r - 380, dl);
  h = lerp(h, -28, lk);

  // Fiume di Selvafonda: valle che scende verso il mare a sud
  if (z > WORLD.riverStart - 300) {
    const dr = Math.abs(x - riverX(z));
    const along = smoothstep(WORLD.riverStart - 300, WORLD.riverStart + 300, z);
    const bed = smoothstep(70, 18, dr) * along;
    const valley = smoothstep(420, 60, dr) * along;
    h = lerp(h, Math.min(h, 14 + dr * 0.25), valley * 0.85);
    h = lerp(h, -5, bed);
  }

  // Altopiano del villaggio
  const dvil = Math.hypot(x - WORLD.village.x, z - WORLD.village.z);
  h = lerp(h, WORLD.village.h, smoothstep(WORLD.village.r, WORLD.village.r - 260, dvil));

  // Vulcano (Mare di Cenere)
  const cone = Math.max(0, 1 - dv / WORLD.volcano.r);
  let hv = Math.pow(cone, 1.6) * 560 - 30 + n3(x * 0.004, z * 0.004) * 18 * cone;
  hv -= smoothstep(150, 40, dv) * 160; // cratere
  if (hv > h) h = hv;

  return h;
}

export function normalAt(x, z, e = 6) {
  const hL = heightAt(x - e, z), hR = heightAt(x + e, z);
  const hD = heightAt(x, z - e), hU = heightAt(x, z + e);
  const nx = hL - hR, ny = 2 * e, nz = hD - hU;
  const len = Math.hypot(nx, ny, nz);
  return [nx / len, ny / len, nz / len];
}
