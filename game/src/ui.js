// HUD, minimappa, linee di velocità, notifiche e pannelli (diario, mappa, città, drago, livelli, multigiocatore, opzioni).
import { heightAt, riverX, region, WORLD } from './terrain.js';
import { xpToNext, rewardFor, MAX_LEVEL, DRAGON_SPECIES, CITY_BUILDINGS, buildingCost, dragonXpToNext, CITY_MAX_STORY } from './data/progression.js';
import { MAIN_QUESTS, SIDE_QUESTS, ACTS, totalMinutes } from './data/quests.js';
import { TOWERS, GALLEON } from './data/layout.js';

const $ = (id) => document.getElementById(id);
const fmtH = (min) => `${Math.floor(min / 60)} h ${String(min % 60).padStart(2, '0')} min`;
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

const saveStatus = (sv) => sv.mode === 'memory' ? 'Non attivo: i progressi di questa sessione non vengono salvati.'
  : sv.mode === 'readonly' ? 'Sola lettura: salvataggio di una versione più recente del gioco.'
    : sv.status === 'ok' ? `Attivo · ultimo salvataggio n. ${sv.seq}` : `Non riuscito: ${sv.describe({ error: sv.lastError })}`;

export class UI {
  constructor(game) {
    this.g = game;
    this.mapImg = this.renderMap(256);
    this.mm = $('minimap').getContext('2d');
    this.fx = $('fx'); this.fxc = this.fx.getContext('2d');
    this.lines = Array.from({ length: 46 }, () => ({ a: Math.random() * 6.28, r: Math.random(), l: 0.1 + Math.random() * 0.25 }));
    this.tab = 'diario';
    this.dmg = 0;
    this.lastTracker = '';
    $('tabs').addEventListener('click', (e) => { const t = e.target.dataset.tab; if (t === 'close') this.close(); else if (t) this.open(t); });
    $('pbody').addEventListener('click', (e) => this.onPanelClick(e));
    $('btn-menu')?.addEventListener('touchstart', (e) => { e.preventDefault(); this.open('diario'); }, { passive: false });
    addEventListener('resize', () => this.resize()); this.resize();
  }

  resize() { const d = Math.min(devicePixelRatio, 2); this.fx.width = innerWidth * d; this.fx.height = innerHeight * d; }

  renderMap(n) {
    const cv = document.createElement('canvas'); cv.width = cv.height = n;
    const ctx = cv.getContext('2d'), img = ctx.createImageData(n, n);
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const x = (i / n - 0.5) * WORLD.size, z = (j / n - 0.5) * WORLD.size, h = heightAt(x, z);
      let r, g, b;
      if (h < 0) { const d = Math.min(1, -h / 40); r = 40 - d * 15; g = 90 - d * 30; b = 130 - d * 30; }
      else if (h < 3) { r = 190; g = 175; b = 130; }
      else if (h > 360) { r = 235; g = 238; b = 245; }
      else { const t = Math.min(1, h / 360); r = 70 + t * 70; g = 110 + t * 30; b = 55 + t * 60; if (x < 300) { r -= 20; g -= 15; } }
      if (Math.hypot(x - WORLD.volcano.x, z - WORLD.volcano.z) < 800 && h > 0) { r = 70; g = 60; b = 55; }
      const k = (j * n + i) * 4; img.data[k] = r; img.data[k + 1] = g; img.data[k + 2] = b; img.data[k + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
    return cv;
  }

  w2m(x, z, size, cx = 0, cz = 0, span = WORLD.size) { return [((x - cx) / span + 0.5) * size, ((z - cz) / span + 0.5) * size]; }

  update(dt, f, sf, obj) {
    const s = this.g.gs.s;
    $('lvl').textContent = s.level;
    $('pname').textContent = s.name;
    $('ptitle').textContent = s.titles[s.titles.length - 1];
    $('xpbar').firstChild.style.width = s.level >= MAX_LEVEL ? '100%' : `${(s.xp / xpToNext(s.level)) * 100}%`;
    $('res').textContent = `🪙 ${s.coins} · 🪵 ${s.materials.legno} · ⛓ ${s.materials.ferro} · 💎 ${s.materials.cristalli}${s.skillPoints ? ` · ✦ ${s.skillPoints} punti` : ''}`;
    const st = this.g.gs.dragonStats;
    $('hpbar').firstChild.style.width = `${Math.max(0, f.hp / st.hp) * 100}%`;
    $('stbar').firstChild.style.width = `${(f.stamina / st.stamina) * 100}%`;
    $('spd').textContent = Math.round(f.speed * 3.6);
    $('alt').textContent = Math.round(f.pos.y);
    $('region').textContent = region(f.pos.x, f.pos.z) + (f.pos.y > WORLD.cloudSea ? ' · sopra le nubi' : '');

    // Tracker missione
    const o = obj;
    let html;
    if (o) {
      html = `<div class="k">${o.kind === 'main' ? 'Storia principale' : 'Missione secondaria'}</div><div class="t">${esc(o.title)}</div><div class="o">${esc(o.label)}</div>`
        + (o.progress ? `<div class="p">${esc(o.progress)}</div>` : '')
        + (o.timer !== undefined ? `<div id="timer" class="${o.timer < 10 ? 'low' : ''}">${o.timer.toFixed(1)} s</div>` : '');
    } else html = `<div class="k">Volo libero</div><div class="o">Apri il diario (J o ☰) per scegliere una missione.</div>`;
    if (html !== this.lastTracker) { $('tracker').innerHTML = html; this.lastTracker = html; }

    this.drawMinimap(f, o);
    this.drawFx(dt, sf, f);
    this.dmg = Math.max(0, this.dmg - dt * 1.5);
    $('vignette').style.boxShadow = `inset 0 0 160px rgba(200,0,0,${(this.dmg * 0.6).toFixed(2)})`;
    const gh = [this.g.ground?.hint, this.g.chars?.hint].filter(Boolean).join(' · ');
    $('hint').textContent = gh ? gh : f.outOfBounds ? 'Le correnti ti riportano verso l\'arcipelago…' : (!this.g.input.isTouch && !this.g.input.locked ? 'Clicca per prendere il controllo di Brace' : '');
  }

  drawMinimap(f, o) {
    const c = this.mm, S = 340, span = 2600;
    const px = 256 / WORLD.size, sw = span * px;
    const [mx, mz] = [(f.pos.x / WORLD.size + 0.5) * 256, (f.pos.z / WORLD.size + 0.5) * 256];
    c.fillStyle = '#1f3a52'; c.fillRect(0, 0, S, S);
    c.drawImage(this.mapImg, mx - sw / 2, mz - sw / 2, sw, sw, 0, 0, S, S);
    const toM = (x, z) => this.w2m(x, z, S, f.pos.x, f.pos.z, span);
    // villaggio
    const [vx, vz] = toM(WORLD.village.x, WORLD.village.z);
    c.fillStyle = '#ffdf8a'; c.beginPath(); c.arc(vx, vz, 7, 0, 6.28); c.fill();
    // obiettivi
    const pts = o?.target ? [o.target] : (o?.targets && !o.hideTargets ? o.targets : []);
    for (const p of pts) {
      let [x, z] = toM(p[0], p[2]);
      const out = x < 8 || x > S - 8 || z < 8 || z > S - 8;
      x = Math.min(S - 10, Math.max(10, x)); z = Math.min(S - 10, Math.max(10, z));
      c.fillStyle = '#ffd36b'; c.strokeStyle = '#000'; c.lineWidth = 2;
      c.beginPath(); if (out) c.arc(x, z, 6, 0, 6.28); else { c.moveTo(x, z - 10); c.lineTo(x + 8, z); c.lineTo(x, z + 10); c.lineTo(x - 8, z); c.closePath(); }
      c.fill(); c.stroke();
    }
    // uova rivelate dalla Torre di Vedetta
    const rev = this.g.gs.mult.reveal;
    if (rev) this.g.world.eggs.forEach((e, i) => {
      if (this.g.gs.s.eggs.includes(i) || f.pos.distanceTo(e.position) > rev) return;
      const [x, z] = toM(e.position.x, e.position.z); c.fillStyle = '#ffb36b'; c.beginPath(); c.arc(x, z, 4, 0, 6.28); c.fill();
    });
    // giocatore
    c.save(); c.translate(S / 2, S / 2); c.rotate(Math.atan2(f.forward.z, f.forward.x) + Math.PI / 2);
    c.fillStyle = '#fff'; c.strokeStyle = '#b3171b'; c.lineWidth = 3;
    c.beginPath(); c.moveTo(0, -14); c.lineTo(10, 10); c.lineTo(0, 5); c.lineTo(-10, 10); c.closePath(); c.fill(); c.stroke();
    c.restore();
    c.fillStyle = 'rgba(255,255,255,.8)'; c.font = 'bold 20px Georgia'; c.fillText('N', S / 2 - 7, 22);
  }

  drawFx(dt, sf, f) {
    const c = this.fxc, W = this.fx.width, H = this.fx.height;
    c.clearRect(0, 0, W, H);
    const k = Math.max(0, (sf - 0.5) / 0.5) * (f.dive > 0.3 || f.speed > 100 ? 1 : 0.5);
    if (k <= 0.02) return;
    const cx = W / 2, cy = H * 0.45, R = Math.hypot(W, H) / 2;
    c.lineCap = 'round';
    for (const l of this.lines) {
      l.r += dt * (1.2 + k * 2.5); if (l.r > 1) { l.r = 0.25 + Math.random() * 0.2; l.a = Math.random() * 6.28; l.l = 0.08 + Math.random() * 0.22; }
      const r0 = l.r * R, r1 = (l.r + l.l) * R;
      c.strokeStyle = `rgba(255,255,255,${(k * 0.55 * l.r).toFixed(3)})`; c.lineWidth = 1.5 + l.r * 2;
      c.beginPath(); c.moveTo(cx + Math.cos(l.a) * r0, cy + Math.sin(l.a) * r0); c.lineTo(cx + Math.cos(l.a) * r1, cy + Math.sin(l.a) * r1); c.stroke();
    }
  }

  toast(title, text = '', kind = '') {
    const el = document.createElement('div'); el.className = `toast card ${kind}`;
    el.innerHTML = `<b>${esc(title)}</b>${text ? `<span>${esc(text)}</span>` : ''}`;
    const box = $('toasts'); box.appendChild(el);
    while (box.children.length > 3) box.firstChild.remove();
    setTimeout(() => { el.style.transition = 'opacity .5s'; el.style.opacity = 0; setTimeout(() => el.remove(), 500); }, kind === 'levelup' ? 6000 : 4200);
  }

  // ---------- Pannelli ----------
  get isOpen() { return $('panel').classList.contains('on'); }
  open(tab) {
    this.tab = tab; $('panel').classList.add('on');
    if (document.pointerLockElement) document.exitPointerLock();
    const tabs = [['diario', 'Diario'], ['mappa', 'Mappa'], ['citta', 'Città'], ['drago', 'Drago'], ['livelli', 'Livelli'], ['multi', 'Multigiocatore'], ['opzioni', 'Opzioni']];
    $('tabs').innerHTML = tabs.map(([k, l]) => `<button data-tab="${k}" class="${k === tab ? 'on' : ''}">${l}</button>`).join('') + '<button class="x" data-tab="close">✕ Riprendi</button>';
    this.render();
    this.g.paused = true;
  }
  close() { $('panel').classList.remove('on'); this.g.paused = false; this.g.gs.save(); if (this.g.running) this.g.audio.start(); }

  render() {
    const b = $('pbody');
    b.innerHTML = this[`tab_${this.tab}`]();
    if (this.tab === 'mappa') this.drawBigMap();
  }

  tab_diario() {
    const qs = this.g.qs, s = this.g.gs.s;
    const row = (q) => {
      const done = qs.isDone(q.id), active = s.active === q.id, unl = qs.isUnlocked(q), play = qs.isPlayable(q);
      const cls = done ? 'done' : active ? 'active' : (!unl || !play) ? 'locked' : '';
      const tag = done ? '✓ completata' : active ? '▶ in corso' : !play ? 'in sviluppo' : !unl ? '🔒 bloccata' : 'disponibile';
      const btn = !done && unl && play && !active ? `<button class="btn" data-track="${q.id}">Traccia</button>` : active ? `<button class="btn ghost" data-abandon="1">Smetti</button>` : '';
      return `<div class="row ${cls}"><div class="grow"><b>${esc(q.title)}</b> <span class="tag">${esc(q.region)}</span> <span class="tag">~${q.minutes} min</span> <span class="tag">${q.xp} PE</span><small>${esc(q.summary)}</small></div><span class="tag">${tag}</span>${btn}</div>`;
    };
    const mainMin = totalMinutes(MAIN_QUESTS), sideMin = totalMinutes(SIDE_QUESTS);
    let h = `<p><span class="stat">Storia: <b>${MAIN_QUESTS.length}</b> missioni · <b>${fmtH(mainMin)}</b></span><span class="stat">Secondarie: <b>${SIDE_QUESTS.length}</b> · <b>${fmtH(sideMin)}</b></span><span class="stat">Totale: <b>${fmtH(mainMin + sideMin)}</b></span><span class="stat">Completate: <b>${s.completed.length}</b></span></p>`;
    ACTS.forEach((a, i) => { h += `<h3>Atto ${['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'][i]} — ${esc(a)}</h3>` + MAIN_QUESTS.filter((q) => q.act === i + 1).map(row).join(''); });
    const cats = [...new Set(SIDE_QUESTS.map((q) => q.cat))];
    h += `<h3>Missioni secondarie</h3>`;
    for (const c of cats) h += `<h3 style="font-size:14px;color:#ddd">${esc(c)}</h3>` + SIDE_QUESTS.filter((q) => q.cat === c).sort((a, b) => (b.steps ? 1 : 0) - (a.steps ? 1 : 0)).map(row).join('');
    return h;
  }

  tab_mappa() {
    return `<canvas id="bigmap" width="1024" height="1024"></canvas><p style="text-align:center;color:#a9a395">Giallo: obiettivo · Rosso: torri dell'Ordine ancora in piedi · Bianco: tu · Oro: Corvaldo</p>`;
  }
  drawBigMap() {
    const cv = $('bigmap'), c = cv.getContext('2d'), S = 1024, f = this.g.flight;
    c.imageSmoothingEnabled = true; c.drawImage(this.mapImg, 0, 0, S, S);
    const m = (x, z) => this.w2m(x, z, S);
    c.strokeStyle = 'rgba(120,180,230,.9)'; c.lineWidth = 3; c.beginPath();
    for (let z = WORLD.riverStart; z < WORLD.riverEnd; z += 50) { const [x, y] = m(riverX(z), z); z === WORLD.riverStart ? c.moveTo(x, y) : c.lineTo(x, y); }
    c.stroke();
    c.font = 'italic 26px Georgia'; c.fillStyle = 'rgba(255,240,200,.95)'; c.textAlign = 'center'; c.shadowColor = '#000'; c.shadowBlur = 6;
    for (const [n, x, z] of [['Corvaldo', WORLD.village.x, WORLD.village.z - 300], ['Selvafonda', -1300, -200], ['Specchio di Nebbia', WORLD.lake.x, WORLD.lake.z], ['Picchi di Gelo', 0, -3000], ['Mare di Cenere', WORLD.volcano.x, WORLD.volcano.z - 600], ['Brughiere di Vento', 1200, 1900]]) { const [x2, y2] = m(x, z); c.fillText(n, x2, y2); }
    c.shadowBlur = 0;
    TOWERS.forEach((t, i) => { if (this.g.gs.s.towers.includes(i)) return; const [x, y] = m(t[0], t[2]); c.fillStyle = '#e04040'; c.fillRect(x - 7, y - 7, 14, 14); });
    if (!this.g.gs.s.galleonDown) { const [x, y] = m(GALLEON.x, GALLEON.z); c.fillStyle = '#e04040'; c.beginPath(); c.arc(x, y, 9, 0, 6.28); c.fill(); }
    const o = this.g.qs.objective();
    const pts = o?.target ? [o.target] : (o?.targets && !o.hideTargets ? o.targets : []);
    for (const p of pts) { const [x, y] = m(p[0], p[2]); c.fillStyle = '#ffd36b'; c.strokeStyle = '#000'; c.lineWidth = 3; c.beginPath(); c.arc(x, y, 11, 0, 6.28); c.fill(); c.stroke(); }
    const [px, py] = m(f.pos.x, f.pos.z);
    c.save(); c.translate(px, py); c.rotate(Math.atan2(f.forward.z, f.forward.x) + Math.PI / 2);
    c.fillStyle = '#fff'; c.strokeStyle = '#b3171b'; c.lineWidth = 4; c.beginPath(); c.moveTo(0, -20); c.lineTo(14, 14); c.lineTo(0, 7); c.lineTo(-14, 14); c.closePath(); c.fill(); c.stroke(); c.restore();
  }

  tab_citta() {
    const gs = this.g.gs, s = gs.s, m = s.materials;
    let h = `<p><span class="stat">🪙 <b>${s.coins}</b></span><span class="stat">🪵 legno <b>${m.legno}</b></span><span class="stat">⛓ ferro <b>${m.ferro}</b></span><span class="stat">💎 cristalli <b>${m.cristalli}</b></span></p>
      <p style="color:#a9a395">Corvaldo cresce con te. Nella storia ogni edificio arriva al grado ${CITY_MAX_STORY}; i gradi 11–20 si sbloccano nell'Era dei Cieli Aperti (post-finale, multigiocatore).</p><div class="grid2">`;
    for (const b of CITY_BUILDINGS) {
      const g = s.city[b.id], r = gs.canUpgrade(b.id), c = buildingCost(g);
      h += `<div class="row"><div class="grow"><b>${b.name}</b> <span class="tag">grado ${g}</span><small>${b.effect}</small>
        <small>Prossimo grado: 🪙${c.coins} · 🪵${c.legno} · ⛓${c.ferro}${c.cristalli ? ` · 💎${c.cristalli}` : ''}</small></div>
        <button class="btn" data-build="${b.id}" ${r.ok ? '' : 'disabled'} title="${esc(r.why)}">Migliora</button></div>`;
    }
    return h + '</div>';
  }

  tab_drago() {
    const gs = this.g.gs, d = gs.s.dragon, st = gs.dragonStats;
    const sp = DRAGON_SPECIES.find((x) => x.id === d.species);
    let h = `<h3>Brace — ${sp.name}</h3><p><span class="stat">Livello drago <b>${d.level}</b>/50</span><span class="stat">PE drago <b>${Math.floor(d.xp)}/${dragonXpToNext(d.level)}</b></span>
      <span class="stat">Velocità <b>${Math.round(st.speed * 100)}%</b></span><span class="stat">Stamina <b>${Math.round(st.stamina)}</b></span><span class="stat">Fuoco <b>${st.fire.toFixed(1)}</b></span><span class="stat">Vita <b>${Math.round(st.hp)}</b></span></p>
      <h3>Addestramento <small style="color:#a9a395">(punti abilità: ${gs.s.skillPoints})</small></h3><div class="grid2">`;
    for (const [k, n, e] of [['ali', 'Ali', '+2% velocità'], ['polmoni', 'Polmoni', '+5% stamina'], ['fiamma', 'Fiamma', '+5% danno del soffio']]) {
      h += `<div class="row"><div class="grow"><b>${n}</b> <span class="tag">${d.upgrades[k]}/20</span><small>${e} per punto</small></div><button class="btn" data-up="${k}" ${gs.s.skillPoints > 0 && d.upgrades[k] < 20 ? '' : 'disabled'}>+1</button></div>`;
    }
    h += `</div><h3>Specie di draghi</h3><p style="color:#a9a395">Un uovo nuovo ogni 10 livelli del giocatore. Cambia l'aspetto del tuo drago tra quelli schiusi.</p><div class="grid2">`;
    for (const x of DRAGON_SPECIES) {
      const un = d.unlocked.includes(x.id);
      h += `<div class="row ${un ? '' : 'locked'}"><div style="width:26px;height:26px;border-radius:50%;background:#${x.color.toString(16).padStart(6, '0')};border:3px solid #${x.accent.toString(16).padStart(6, '0')}"></div>
        <div class="grow"><b>${x.name}</b> <span class="tag">${x.element}</span> <span class="tag">liv. ${x.unlock}</span><small>${esc(x.desc)}</small></div>
        ${un ? (d.species === x.id ? '<span class="tag">in sella</span>' : `<button class="btn" data-species="${x.id}">Scegli</button>`) : '<span class="tag">🔒</span>'}</div>`;
    }
    return h + '</div>';
  }

  tab_livelli() {
    const s = this.g.gs.s;
    let h = `<p><span class="stat">Livello <b>${s.level}</b>/${MAX_LEVEL}</span><span class="stat">PE <b>${s.xp}/${s.level >= MAX_LEVEL ? '—' : xpToNext(s.level)}</b></span><span class="stat">Titoli: <b>${esc(s.titles.join(', '))}</b></span></p>
      <p style="color:#a9a395">Ogni livello dà un premio. Ogni 10: un uovo di drago. Ogni 5: un progetto per la città. Livelli 15, 25, 35, 50, 65, 75, 85, 100: titolo e abilità speciale.</p><div class="lvlgrid">`;
    for (let L = 2; L <= MAX_LEVEL; L++) {
      const r = rewardFor(L), mil = L % 5 === 0;
      h += `<div class="lv ${L <= s.level ? 'got' : ''} ${L === s.level + 1 ? 'cur' : ''} ${mil ? 'mil' : ''}"><b>Liv. ${L}</b> · 🪙${r.coins} · ✦${r.skillPoints}<br>${r.items.map((i) => esc(i.label)).join('<br>')}</div>`;
    }
    return h + '</div>';
  }

  tab_multi() {
    const done = MAIN_QUESTS.every((q) => this.g.qs.isDone(q.id));
    return `<h3>Era dei Cieli Aperti — modalità multigiocatore post-finale</h3>
      <p>${done ? 'Hai completato la storia: il multigiocatore è sbloccato.' : '<span class="tag">🔒 si sblocca alla fine della storia (Atto XII)</span>'}</p>
      <p>Dopo il finale l'arcipelago resta aperto e diventa condiviso: si continua a esplorare l'open world con altri cavalieri, si sale fino al livello 100, si portano i draghi al livello 50 e gli edifici della città fino al grado 20.</p>
      <div class="grid2">
        <div class="row"><div class="grow"><b>Stormi (cooperativo, 2–8)</b><small>Incursioni contro le fortezze superstiti della Catena Muta, cacce ai Titani del cielo, eventi mondiali settimanali.</small></div></div>
        <div class="row"><div class="grow"><b>Corse dei Cieli (competitivo)</b><small>Classifiche sulle 10 piste, gare in tempo reale fino a 8 giocatori.</small></div></div>
        <div class="row"><div class="grow"><b>Città condivisa del clan</b><small>Gli edifici salgono dal grado 11 al 20 con i contributi di tutto il clan.</small></div></div>
        <div class="row"><div class="grow"><b>Allevamento</b><small>Scambio di uova, incroci di colore, gare tra draghi del clan.</small></div></div>
      </div>
      <p style="color:#a9a395">Stato tecnico: in questo prototipo il multigiocatore non è ancora collegato a un server. L'architettura prevista è descritta nel documento di design (docs/GDD.md, "Multigiocatore").</p>`;
  }

  tab_opzioni() {
    const st = this.g.gs.s.settings, sv = this.g.saves;
    return `<h3>Opzioni</h3>
      <div class="row"><div class="grow"><b>Inverti asse verticale</b><small>Muso in su tirando il mouse verso di te, come un aereo.</small></div><button class="btn ghost" data-opt="invertY">${st.invertY ? 'Attivo' : 'Spento'}</button></div>
      <div class="row"><div class="grow"><b>Qualità grafica</b><small>Alta: riflessi e ombre nitidi (PC). Media: telefoni recenti. Bassa: telefoni economici. Riavvia il mondo.</small></div>${['alta', 'media', 'bassa'].map((q) => `<button class="btn ${this.g.qName === q ? '' : 'ghost'}" data-q="${q}">${q}</button>`).join('')}</div>
      <div class="row"><div class="grow"><b>Musica</b></div><button class="btn ghost" data-opt="music">${st.music ? 'Attiva' : 'Spenta'}</button></div>
      <div class="row"><div class="grow"><b>Nome del cavaliere</b></div><input id="pn" value="${esc(this.g.gs.s.name)}" maxlength="16" style="background:#111;color:#fff;border:1px solid #555;border-radius:6px;padding:6px"><button class="btn ghost" data-opt="name">Salva</button></div>
      <div class="row"><div class="grow"><b>Tempo di gioco</b><small>${Math.round(this.g.gs.s.stats.playTime / 60)} minuti · ${(this.g.gs.s.stats.distance / 1000).toFixed(1)} km volati</small></div></div>
      <div class="row"><div class="grow"><b>Nuova partita</b><small>I progressi attuali vengono conservati in una copia di sicurezza (al massimo ${sv.maxBackups}).</small></div><button class="btn ghost" data-opt="reset">Nuova partita</button></div>
      <div class="row"><div class="grow"><b>Salvataggio</b><small>${esc(saveStatus(sv))}</small></div></div>
      ${sv.listBackups().map((b) => b.status === 'ok'
    ? `<div class="row"><div class="grow"><b>Copia del ${esc(new Date(b.meta.savedAt).toLocaleString('it-IT'))}</b><small>${esc(b.summary.name || '')} · livello ${b.summary.level} · ${b.summary.completed} missioni · ${esc(b.summary.reason)}</small></div><button class="btn ghost" data-restore="${esc(b.key)}">Ripristina</button><button class="btn ghost" data-delbk="${esc(b.key)}">Elimina</button></div>`
    : `<div class="row"><div class="grow"><b>Copia illeggibile</b><small>${esc(b.reason || b.status)}</small></div><button class="btn ghost" data-delbk="${esc(b.key)}">Elimina</button></div>`).join('')}
      ${sv.quarantineKeys().length ? `<div class="row"><div class="grow"><b>Salvataggi danneggiati conservati: ${sv.quarantineKeys().length}</b><small>Non recuperabili dal gioco; occupano spazio.</small></div><button class="btn ghost" data-opt="delq">Elimina</button></div>` : ''}`;
  }

  onPanelClick(e) {
    const d = e.target.dataset; const g = this.g;
    if (d.track) { g.qs.start(d.track); this.close(); }
    else if (d.abandon) { g.qs.abandon(); this.render(); }
    else if (d.build) { if (g.gs.upgradeBuilding(d.build)) { g.city.build(g.gs.s.city); g.audio.questDone(); } this.render(); }
    else if (d.up) { g.gs.upgradeDragon(d.up); this.render(); }
    else if (d.species) { const sp = g.gs.setSpecies(d.species); if (sp) g.dragon.setSpecies(sp); this.render(); }
    else if (d.opt === 'invertY') { g.gs.s.settings.invertY = !g.gs.s.settings.invertY; g.input.invertY = g.gs.s.settings.invertY; this.render(); }
    else if (d.opt === 'music') { g.gs.s.settings.music = !g.gs.s.settings.music; g.audio.musicOn = g.gs.s.settings.music; this.render(); }
    else if (d.opt === 'name') { const v = $('pn').value.trim(); if (v) g.gs.s.name = v; g.gs.save(); this.render(); }
    else if (d.q) { g.gs.s.settings.quality = d.q; g.gs.s.pos = g.flight.pos.toArray(); g.gs.save(); location.reload(); }
    else if (d.opt === 'reset') {
      if (!confirm('Nuova partita? I progressi attuali verranno conservati in una copia di sicurezza, ripristinabile da qui.')) return;
      const r = g.gs.reset(); if (r.ok) location.reload(); else { alert(g.saves.describe(r) + (r.note ? `\n${r.note}` : '')); this.render(); }
    } else if (d.restore) {
      if (!confirm('Ripristinare questa copia? Lo stato attuale verrà prima conservato in una nuova copia di sicurezza.')) return;
      g.gs.s.pos = g.flight.pos.toArray();
      const r = g.gs.restore(d.restore); if (r.ok) location.reload(); else { alert(g.saves.describe(r) + (r.note ? `\n${r.note}` : '')); this.render(); }
    } else if (d.delbk) { if (confirm('Eliminare definitivamente questa copia di sicurezza?')) { g.saves.deleteBackup(d.delbk); this.render(); } }
    else if (d.opt === 'delq') { if (confirm('Eliminare definitivamente i salvataggi danneggiati conservati?')) { g.saves.deleteQuarantine(); this.render(); } }
  }
}
