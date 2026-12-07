// Attività dei personaggi: dati (punti del villaggio + programmi) e l'esecutore, puri.
// Un punto ("spot") è definito rispetto a un edificio di Corvaldo: angolo in gradi sul piano XZ (0 = +X) e
// distanza dal bordo; face = verso dove guardare durante l'attività ('in' = l'edificio, 'out' = all'esterno).
export const SPOTS = {
  'fucina:incudine': { b: 'fucina', deg: 40, gap: 2.6, face: 'in' },
  'fucina:legnaia': { b: 'fucina', deg: 120, gap: 2.4, face: 'in' },
  'mercato:banco': { b: 'mercato', deg: 200, gap: 2.4, face: 'in' },
  'stalle:campo': { b: 'stalle', deg: 220, gap: 7, face: 'out' },
  'torre:vedetta': { b: 'torre', deg: 120, gap: 2.5, face: 'out' },
  'porto:molo': { b: 'porto', deg: 200, gap: 3, face: 'out' },
  'sala:ingresso': { b: 'sala', deg: 90, gap: 3, face: 'out' },
  'sala:focolare': { b: 'sala', deg: 160, gap: 2.6, face: 'out' },
  'mercato:piazza': { b: 'mercato', deg: 250, gap: 9, face: 'out' },
};
// act: work (lavoro sul posto), idle (sosta), patrol (giro di ronda: cammino + breve sosta)
// anim: variazione procedurale leggera durante il lavoro (i modelli provvisori hanno solo idle e walk)
export const SCHEDULES = {
  gunnar: [
    { to: 'fucina:incudine', act: 'work', anim: 'forge', dur: [18, 30] },
    { to: 'fucina:legnaia', act: 'work', anim: 'gather', dur: [5, 8] },
    { to: 'fucina:incudine', act: 'work', anim: 'forge', dur: [18, 30] },
    { to: 'mercato:banco', act: 'work', anim: 'trade', dur: [8, 12] },
  ],
  dagna: [
    { to: 'stalle:campo', act: 'work', anim: 'train', dur: [14, 22] },
    { to: 'torre:vedetta', act: 'patrol', anim: 'watch', dur: [6, 10] },
    { to: 'porto:molo', act: 'patrol', anim: 'watch', dur: [5, 8] },
    { to: 'stalle:campo', act: 'work', anim: 'train', dur: [14, 22] },
  ],
  hakon: [
    { to: 'sala:ingresso', act: 'work', anim: 'oversee', dur: [25, 40] },
    { to: 'porto:molo', act: 'work', anim: 'oversee', dur: [12, 18] },
    { to: 'mercato:piazza', act: 'work', anim: 'oversee', dur: [8, 12] },
  ],
  ilse: [
    { to: 'sala:focolare', act: 'work', anim: 'tend', dur: [30, 50] },
    { to: 'mercato:piazza', act: 'idle', anim: null, dur: [8, 14] },
  ],
};

// Risolve gli spot in coordinate: prova l'angolo indicato e poi angoli vicini finché il punto è percorribile.
export function resolveSpots(buildings, walkable, spots = SPOTS) {
  const out = {}, issues = [];
  for (const [id, s] of Object.entries(spots)) {
    const b = buildings[s.b];
    if (!b) { issues.push(`${id}: edificio ${s.b} assente`); continue; }
    let found = null;
    for (const off of [0, 15, -15, 30, -30, 45, -45, 60, -60, 90, -90]) {
      const a = (s.deg + off) * Math.PI / 180, r = b.r + s.gap, x = b.x + Math.cos(a) * r, z = b.z + Math.sin(a) * r;
      if (walkable(x, z)) { found = { x, z, off }; break; }
    }
    if (!found) { issues.push(`${id}: nessun punto percorribile`); continue; }
    if (found.off) issues.push(`${id}: angolo corretto di ${found.off}°`);
    const fy = Math.atan2(b.x - found.x, b.z - found.z);
    out[id] = { x: found.x, z: found.z, faceYaw: s.face === 'in' ? fy : fy + Math.PI };
  }
  return { spots: out, issues };
}

// Esecutore di un programma: travel (verso lo spot) → perform (attività per dur secondi) → passo successivo.
export class ActivityRunner {
  constructor(steps, rnd = Math.random) { this.steps = steps; this.rnd = rnd; this.i = 0; this.phase = 'travel'; this.t = 0; this.fails = 0; this.hold = 0; }
  get step() { return this.steps[this.i]; }
  arrived() { const [a, b] = this.step.dur; this.phase = 'perform'; this.t = a + (b - a) * this.rnd(); this.fails = 0; }
  next() { this.i = (this.i + 1) % this.steps.length; this.phase = 'travel'; this.t = 0; }
  // percorso impossibile o blocco: si passa al passo successivo; se falliscono tutti, sosta e riprova più tardi
  skip() { this.fails++; this.next(); if (this.fails >= this.steps.length) { this.fails = 0; this.hold = 10; } }
  tick(dt) {
    if (this.hold > 0) { this.hold -= dt; return; }
    if (this.phase === 'perform') { this.t -= dt; if (this.t <= 0) this.next(); }
  }
  get waiting() { return this.hold > 0; }
}
