// Posizioni fisse del mondo: isole volanti, nave, torri, uova, anelli delle corse.
import { heightAt, riverX, WORLD } from '../terrain.js';

export const FLOATING_ISLANDS = [
  { name: 'Rocca Sospesa', x: 1500, y: 520, z: -150, r: 150, castle: true },
  { x: 1050, y: 380, z: -600, r: 70 }, { x: 1900, y: 430, z: -650, r: 80 },
  { x: 2200, y: 330, z: 0, r: 60 }, { x: 1950, y: 600, z: 450, r: 90 },
  { x: 1100, y: 300, z: 300, r: 55 }, { x: 800, y: 460, z: -150, r: 65 },
  { x: 1500, y: 720, z: -800, r: 75 }, { x: 2400, y: 520, z: -400, r: 60 },
  { x: 1300, y: 420, z: 700, r: 70 }, { x: 1700, y: 280, z: -1000, r: 50 },
  { x: 2500, y: 380, z: 500, r: 55 },
];
// Spessore della parte erbosa delle isole (in alto) e profondità della radice di roccia (in basso)
export const ISLAND_TOP = 12;
export const islandBottom = (isl) => isl.y - isl.r * 1.6;

export const GALLEON = { x: 1150, z: 300, heading: 0.6 };

const g = (x, z, off = 0) => [x, Math.max(heightAt(x, z), WORLD.water) + off, z];

export const TOWERS = [
  g(-900, -400), g(300, 1600), g(-200, -2150), g(2450, -1650), g(-1500, 600),
];

export const EGGS = [
  // sulle isole volanti
  [1050, 380 + ISLAND_TOP + 2, -600], [1950, 600 + ISLAND_TOP + 2, 450], [1500, 720 + ISLAND_TOP + 2, -800],
  // a terra
  g(riverX(400) + 90, 400, 2), g(-1650, -900, 2), g(-300, -2600, 2), g(2750, 2900, 4),
  g(600, 2400, 2), g(-2700, 1500, 2), g(2900, -1200, 2),
];

// Missioni principali giocabili ------------------------------------------------
const ringCircle = (cx, cz, r, n, y0, y1, phase = 0) => Array.from({ length: n }, (_, i) => {
  const a = phase + (i / n) * Math.PI * 2;
  const x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r;
  const y = Math.max(heightAt(x, z), 0) + y0 + (y1 - y0) * Math.sin(i / n * Math.PI);
  return [x, y, z];
});

export const COURSES = {
  primoVolo: ringCircle(WORLD.village.x, WORLD.village.z, 380, 8, 45, 110, -Math.PI / 2),
  fiume: Array.from({ length: 10 }, (_, i) => { const z = -1400 + i * 380; return [riverX(z), 9, z]; }),
  scaglie: Array.from({ length: 5 }, (_, i) => { const z = -1200 + i * 760 + 190; return [riverX(z) + (i % 2 ? 30 : -30), 6, z]; }),
  // quote relative al terreno: gli anelli non finiscono mai dentro le colline
  fiordo: [
    [-2300, 2700, 40], [-1800, 2950, 30], [-1200, 3150, 30], [-600, 3350, 28],
    [riverX(3400), 3400, 20], [200, 3250, 35], [700, 2950, 40], [1100, 2600, 45],
  ].map(([x, z, off]) => g(x, z, off)),
  isole: [
    [700, 420, -150], [1050, 425, -600], [1500, 560, -1000], [1900, 470, -650], [2400, 560, -400],
    [2200, 370, 0], [2500, 420, 500], [1950, 640, 450], [1300, 460, 700], [1100, 340, 300], [1500, 600, 90],
  ],
  nubi: ringCircle(1500, -150, 900, 10, 1010, 1120, 0).map(([x, , z], i) => [x, 1010 + (i % 3) * 45, z]),
};
