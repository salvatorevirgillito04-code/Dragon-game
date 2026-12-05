// Input: tastiera + mouse (puntatore bloccato) + controlli touch (joystick virtuale e pulsanti).
export class Input {
  constructor(canvas) {
    this.keys = new Set();
    this.mouse = { dx: 0, dy: 0, down: false };
    this.touch = { x: 0, y: 0, active: false };
    this.buttons = { boost: false, fire: false, up: false, brake: false };
    this.pressed = new Set(); // tasti premuti in questo frame
    this.invertY = false;
    this.isTouch = matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;
    this.canvas = canvas;

    addEventListener('keydown', (e) => {
      if (e.target.tagName === 'INPUT') return;
      if (!this.keys.has(e.code)) this.pressed.add(e.code);
      this.keys.add(e.code);
      if (['Space', 'Tab', 'ArrowUp', 'ArrowDown'].includes(e.code)) e.preventDefault();
    });
    addEventListener('keyup', (e) => this.keys.delete(e.code));
    addEventListener('blur', () => { this.keys.clear(); this.mouse.down = false; });
    canvas.addEventListener('mousedown', (e) => {
      if (this.isTouch) return;
      if (document.pointerLockElement !== canvas) { canvas.requestPointerLock?.(); return; }
      if (e.button === 0) this.mouse.down = true;
    });
    addEventListener('mouseup', () => { this.mouse.down = false; });
    addEventListener('mousemove', (e) => {
      if (document.pointerLockElement === canvas) { this.mouse.dx += e.movementX; this.mouse.dy += e.movementY; }
    });
    this.setupTouch();
  }

  get locked() { return document.pointerLockElement === this.canvas; }

  setupTouch() {
    const pad = document.getElementById('joy');
    const knob = document.getElementById('joy-knob');
    if (!pad) return;
    let id = null, cx = 0, cy = 0;
    const R = 55;
    pad.addEventListener('touchstart', (e) => {
      const t = e.changedTouches[0]; id = t.identifier;
      const r = pad.getBoundingClientRect(); cx = r.left + r.width / 2; cy = r.top + r.height / 2;
      this.touch.active = true; e.preventDefault();
    }, { passive: false });
    const move = (e) => {
      for (const t of e.changedTouches) if (t.identifier === id) {
        let dx = t.clientX - cx, dy = t.clientY - cy; const l = Math.hypot(dx, dy);
        if (l > R) { dx *= R / l; dy *= R / l; }
        this.touch.x = dx / R; this.touch.y = dy / R;
        knob.style.transform = `translate(${dx}px, ${dy}px)`;
        e.preventDefault();
      }
    };
    const end = (e) => {
      for (const t of e.changedTouches) if (t.identifier === id) {
        id = null; this.touch.active = false; this.touch.x = this.touch.y = 0; knob.style.transform = '';
      }
    };
    pad.addEventListener('touchmove', move, { passive: false });
    pad.addEventListener('touchend', end); pad.addEventListener('touchcancel', end);
    for (const [elId, key] of [['btn-boost', 'boost'], ['btn-fire', 'fire'], ['btn-up', 'up'], ['btn-brake', 'brake']]) {
      const el = document.getElementById(elId); if (!el) continue;
      el.addEventListener('touchstart', (e) => { this.buttons[key] = true; el.classList.add('on'); e.preventDefault(); }, { passive: false });
      const off = () => { this.buttons[key] = false; el.classList.remove('on'); };
      el.addEventListener('touchend', off); el.addEventListener('touchcancel', off);
    }
    const mount = document.getElementById('btn-mount');
    mount?.addEventListener('touchstart', (e) => { this.pressed.add('KeyG'); mount.classList.add('on'); e.preventDefault(); }, { passive: false });
    mount?.addEventListener('touchend', () => mount.classList.remove('on'));
    // a piedi: trascinare sulla parte destra dello schermo gira la telecamera
    let lookId = null, lx = 0, ly = 0;
    this.canvas.addEventListener('touchstart', (e) => {
      for (const t of e.changedTouches) if (lookId === null && t.clientX > innerWidth * 0.4) { lookId = t.identifier; lx = t.clientX; ly = t.clientY; }
    }, { passive: true });
    this.canvas.addEventListener('touchmove', (e) => {
      for (const t of e.changedTouches) if (t.identifier === lookId) { this.mouse.dx += (t.clientX - lx) * 1.6; this.mouse.dy += (t.clientY - ly) * 1.6; lx = t.clientX; ly = t.clientY; }
    }, { passive: true });
    const lend = (e) => { for (const t of e.changedTouches) if (t.identifier === lookId) lookId = null; };
    this.canvas.addEventListener('touchend', lend); this.canvas.addEventListener('touchcancel', lend);
    const roll = document.getElementById('btn-roll');
    roll?.addEventListener('touchstart', (e) => { this.pressed.add('KeyE'); e.preventDefault(); }, { passive: false });
  }

  // Restituisce gli assi di volo normalizzati
  axes(dt) {
    const k = this.keys;
    let pitch = 0, yaw = 0;
    // pitch positivo = muso in su. W/freccia su = sali, S/freccia giù = scendi (invertibile)
    if (k.has('KeyW') || k.has('ArrowUp')) pitch += 1;
    if (k.has('KeyS') || k.has('ArrowDown')) pitch -= 1;
    if (k.has('KeyA') || k.has('ArrowLeft')) yaw -= 1;
    if (k.has('KeyD') || k.has('ArrowRight')) yaw += 1;
    // mouse: spostamento → velocità di virata (smorzata)
    const ms = 0.045;
    yaw += this.mouse.dx * ms; pitch -= this.mouse.dy * ms * (this.invertY ? -1 : 1);
    this.mouse.dx = 0; this.mouse.dy = 0;
    if (this.touch.active) { yaw += this.touch.x; pitch -= this.touch.y * (this.invertY ? -1 : 1); }
    const c = (v) => Math.max(-1.6, Math.min(1.6, v));
    return {
      pitch: c(pitch), yaw: c(yaw),
      boost: k.has('ShiftLeft') || k.has('ShiftRight') || this.buttons.boost,
      fire: this.mouse.down || k.has('KeyF') || this.buttons.fire,
      up: k.has('Space') || this.buttons.up,
      brake: k.has('KeyC') || k.has('ControlLeft') || this.buttons.brake,
    };
  }

  // Assi per camminare: x = destra, y = avanti, look = rotazione telecamera
  move() {
    const k = this.keys;
    let x = 0, y = 0;
    if (k.has('KeyW') || k.has('ArrowUp')) y += 1;
    if (k.has('KeyS') || k.has('ArrowDown')) y -= 1;
    if (k.has('KeyA') || k.has('ArrowLeft')) x -= 1;
    if (k.has('KeyD') || k.has('ArrowRight')) x += 1;
    if (this.touch.active) { x += this.touch.x; y -= this.touch.y; }
    const lookX = this.mouse.dx * 0.0035, lookY = this.mouse.dy * 0.0025 * (this.invertY ? -1 : 1);
    this.mouse.dx = 0; this.mouse.dy = 0;
    return { x, y, lookX, lookY, run: k.has('ShiftLeft') || k.has('ShiftRight') || this.buttons.boost };
  }

  wasPressed(code) { return this.pressed.has(code); }
  endFrame() { this.pressed.clear(); }
}
