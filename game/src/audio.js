// Audio procedurale con Web Audio: vento, battito d'ali, soffio di fuoco, anelli, livello su, musica d'ambiente.
// Nessun file esterno: tutto sintetizzato, quindi gratuito e senza licenze.
export class GameAudio {
  constructor() { this.ctx = null; this.enabled = true; this.musicOn = true; }

  start() {
    if (this.ctx) { this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    const ctx = this.ctx = new AC();
    this.master = ctx.createGain(); this.master.gain.value = 0.8; this.master.connect(ctx.destination);
    // rumore bianco riutilizzabile
    const len = ctx.sampleRate * 2, buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    this.noise = buf;
    // vento continuo
    const src = ctx.createBufferSource(); src.buffer = buf; src.loop = true;
    this.windF = ctx.createBiquadFilter(); this.windF.type = 'bandpass'; this.windF.frequency.value = 400; this.windF.Q.value = 0.6;
    this.windG = ctx.createGain(); this.windG.gain.value = 0;
    src.connect(this.windF); this.windF.connect(this.windG); this.windG.connect(this.master); src.start();
    this.startMusic();
  }

  setWind(speed, altitude) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime, s = Math.min(1, speed / 160);
    this.windG.gain.setTargetAtTime(0.03 + s * s * 0.35, t, 0.2);
    this.windF.frequency.setTargetAtTime(250 + s * 1300 + (altitude > 950 ? 200 : 0), t, 0.2);
  }

  env(node, a, peak, dur) {
    const t = this.ctx.currentTime; node.gain.setValueAtTime(0.0001, t);
    node.gain.exponentialRampToValueAtTime(peak, t + a); node.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  }

  flap(strength = 1) {
    if (!this.ctx) return;
    const o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = 'sine'; o.frequency.setValueAtTime(90, this.ctx.currentTime); o.frequency.exponentialRampToValueAtTime(40, this.ctx.currentTime + 0.25);
    o.connect(g); g.connect(this.master); this.env(g, 0.02, 0.25 * strength, 0.3); o.start(); o.stop(this.ctx.currentTime + 0.35);
    this.noiseBurst(600, 0.5, 0.12 * strength, 0.25, 'lowpass');
  }

  noiseBurst(freq, q, vol, dur, type = 'bandpass', sweepTo = null) {
    if (!this.ctx) return;
    const s = this.ctx.createBufferSource(); s.buffer = this.noise;
    const f = this.ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
    if (sweepTo) f.frequency.exponentialRampToValueAtTime(sweepTo, this.ctx.currentTime + dur);
    const g = this.ctx.createGain(); s.connect(f); f.connect(g); g.connect(this.master);
    this.env(g, 0.01, vol, dur); s.start(0, Math.random()); s.stop(this.ctx.currentTime + dur + 0.05);
  }

  fire() { this.noiseBurst(900, 0.8, 0.35, 0.45, 'bandpass', 250); }
  explosion() { this.noiseBurst(300, 0.4, 0.7, 1.2, 'lowpass', 60); }
  splash() { this.noiseBurst(2500, 0.6, 0.18, 0.4, 'highpass'); }
  hit() { this.noiseBurst(180, 1, 0.5, 0.3, 'lowpass'); }

  tone(freq, dur = 0.25, vol = 0.18, type = 'triangle', delay = 0) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + delay;
    const o = this.ctx.createOscillator(), g = this.ctx.createGain(); o.type = type; o.frequency.value = freq;
    o.connect(g); g.connect(this.master);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.start(t); o.stop(t + dur + 0.05);
  }
  ring() { this.tone(784, 0.25); this.tone(1175, 0.35, 0.14, 'triangle', 0.08); }
  pickup() { [988, 1319, 1568].forEach((f, i) => this.tone(f, 0.3, 0.12, 'sine', i * 0.07)); }
  levelUp() { [523, 659, 784, 1047, 784, 1047].forEach((f, i) => this.tone(f, 0.45, 0.16, 'triangle', i * 0.11)); }
  questDone() { [392, 523, 659, 784].forEach((f, i) => this.tone(f, 0.6, 0.15, 'sine', i * 0.15)); }
  fail() { [330, 262].forEach((f, i) => this.tone(f, 0.5, 0.15, 'sawtooth', i * 0.2)); }

  // Musica d'ambiente: accordi lenti (Re minore, Si♭, Fa, Do) con arpeggio leggero
  startMusic() {
    const ctx = this.ctx;
    this.musicG = ctx.createGain(); this.musicG.gain.value = 0.07;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1400;
    this.musicG.connect(lp); lp.connect(this.master);
    const chords = [[146.8, 220, 293.7, 349.2], [116.5, 233.1, 293.7, 349.2], [174.6, 261.6, 349.2, 440], [130.8, 261.6, 329.6, 392]];
    let i = 0;
    const play = () => {
      if (!this.ctx) return;
      const ch = chords[i % chords.length], t = ctx.currentTime;
      if (this.musicOn) {
        for (const f of ch) {
          const o = ctx.createOscillator(), g = ctx.createGain(); o.type = 'triangle'; o.frequency.value = f; o.detune.value = (Math.random() - 0.5) * 8;
          o.connect(g); g.connect(this.musicG);
          g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.5, t + 1.6); g.gain.exponentialRampToValueAtTime(0.0001, t + 7.5);
          o.start(t); o.stop(t + 7.6);
        }
        for (let k = 0; k < 6; k++) {
          const o = ctx.createOscillator(), g = ctx.createGain(); o.type = 'sine'; o.frequency.value = ch[(k * 2) % 4] * 2;
          const tt = t + 0.5 + k * 1.0; o.connect(g); g.connect(this.musicG);
          g.gain.setValueAtTime(0.0001, tt); g.gain.exponentialRampToValueAtTime(0.35, tt + 0.05); g.gain.exponentialRampToValueAtTime(0.0001, tt + 1.4);
          o.start(tt); o.stop(tt + 1.5);
        }
      }
      i++;
      setTimeout(play, 6000);
    };
    play();
  }
}
