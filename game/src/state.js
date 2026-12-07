// Stato del giocatore, salvataggio, livelli, premi, città e drago.
import { xpToNext, rewardFor, MAX_LEVEL, dragonXpToNext, dragonStats, MAX_DRAGON_LEVEL, CITY_BUILDINGS, buildingCost, CITY_MAX_STORY, DRAGON_SPECIES } from './data/progression.js';
import { syncLegacyToStory } from './save/sync.js';

export function newState() {
  return {
    v: 1, name: 'Arin', level: 1, xp: 0, coins: 100, skillPoints: 0,
    materials: { legno: 40, ferro: 20, cristalli: 0 },
    inventory: [], cosmetics: [], titles: ['Apprendista del Faro'], abilities: [],
    dragon: { species: 'ombravento', level: 1, xp: 0, unlocked: ['ombravento'], upgrades: { ali: 0, polmoni: 0, fiamma: 0 } },
    city: Object.fromEntries(CITY_BUILDINGS.map((b) => [b.id, 1])),
    completed: [], active: 'm1.1', eggs: [], towers: [], regions: [], galleonDown: false,
    stats: { distance: 0, playTime: 0, fireballs: 0 }, settings: { invertY: false, music: true, quality: 'auto' },
    pos: null,
  };
}

export class GameState {
  // saves: SaveManager (save/saveManager.js) · boot: esito del caricamento { game, story }
  constructor(bus, saves, boot) {
    this.bus = bus; // funzione(evento, dati) per notifiche UI
    this.saves = saves;
    this.s = boot.game; this.story = boot.story;
  }
  // Documento da salvare: stato di gioco + stato narrativo sincronizzato col motore missioni storico.
  payload() { this.story = syncLegacyToStory(this.s, this.story).story; return { game: this.s, story: this.story }; }
  // Se una scrittura precedente è in sospeso (C1) si riconcilia una volta (onPending, fornito dall'host narrativo)
  // e si riprova; se resta indeterminata non si scrive nulla.
  _settled(fn) { let r = fn(); if (!r.ok && r.error === 'pending' && this.onPending?.()) r = fn(); return r; }
  save() { const r = this._settled(() => this.saves.save(this.payload())); this.bus('save', r); return r; }
  // Nuova partita non distruttiva: prima una copia di sicurezza verificata; se fallisce, nulla cambia.
  reset() { const r = this._settled(() => this.saves.reset(this.payload())); if (r.ok) { this.s = r.game; this.story = r.story; } return r; }
  restore(key) { const r = this._settled(() => this.saves.restore(key, this.payload())); if (r.ok) { this.s = r.game; this.story = r.story; } return r; }

  // Moltiplicatori dati dalla città
  get mult() {
    const c = this.s.city;
    return {
      xp: 1 + (c.sala - 1) * 0.05, coins: 1 + (c.mercato - 1) * 0.06, fire: 1 + (c.fucina - 1) * 0.04,
      dragonXp: 1 + (c.stalle - 1) * 0.03, materials: 1 + (c.porto - 1) * 0.03, reveal: c.torre >= 3 ? (c.torre - 2) * 600 : 0,
    };
  }

  get dragonStats() {
    const st = dragonStats(this.s.dragon.level), u = this.s.dragon.upgrades;
    st.speed *= 1 + u.ali * 0.02; st.stamina *= 1 + u.polmoni * 0.05; st.fire *= (1 + u.fiamma * 0.05) * this.mult.fire;
    if (this.s.abilities.some((a) => a.startsWith('Fiamma Blu'))) st.fire *= 1.5;
    return st;
  }

  addXp(amount, reason = '') {
    if (this.s.level >= MAX_LEVEL) return 0;
    const gain = Math.round(amount * this.mult.xp);
    this.s.xp += gain;
    this.bus('xp', { gain, reason });
    while (this.s.level < MAX_LEVEL && this.s.xp >= xpToNext(this.s.level)) {
      this.s.xp -= xpToNext(this.s.level);
      this.s.level++;
      const r = rewardFor(this.s.level);
      this.grant(r);
      this.bus('levelup', r);
    }
    if (this.s.level >= MAX_LEVEL) this.s.xp = 0;
    return gain;
  }

  grant(r) {
    this.s.coins += r.coins; this.s.skillPoints += r.skillPoints;
    for (const it of r.items) {
      if (it.type === 'material') this.s.materials[it.id] = (this.s.materials[it.id] || 0) + it.qty;
      else if (it.type === 'egg') { if (!this.s.dragon.unlocked.includes(it.id)) this.s.dragon.unlocked.push(it.id); }
      else if (it.type === 'cosmetic') this.s.cosmetics.push(it.id);
      else if (it.type === 'title') this.s.titles.push(it.id);
      else if (it.type === 'ability') this.s.abilities.push(it.id);
      else this.s.inventory.push(it.label);
    }
  }

  addCoins(n) { const g = Math.round(n * this.mult.coins); this.s.coins += g; return g; }
  addMaterials(m) {
    const out = {};
    for (const [k, v] of Object.entries(m)) { const g = Math.round(v * this.mult.materials); this.s.materials[k] = (this.s.materials[k] || 0) + g; out[k] = g; }
    return out;
  }

  addDragonXp(amount) {
    const d = this.s.dragon;
    if (d.level >= MAX_DRAGON_LEVEL) return;
    d.xp += amount * this.mult.dragonXp;
    while (d.level < MAX_DRAGON_LEVEL && d.xp >= dragonXpToNext(d.level)) {
      d.xp -= dragonXpToNext(d.level); d.level++;
      this.bus('dragonlevel', { level: d.level });
    }
  }

  upgradeDragon(key) {
    const u = this.s.dragon.upgrades;
    if (this.s.skillPoints <= 0 || u[key] >= 20) return false;
    u[key]++; this.s.skillPoints--; this.save(); return true;
  }

  setSpecies(id) {
    if (!this.s.dragon.unlocked.includes(id)) return null;
    this.s.dragon.species = id; this.save();
    return DRAGON_SPECIES.find((s) => s.id === id);
  }

  canUpgrade(id) {
    const g = this.s.city[id];
    if (g >= CITY_MAX_STORY) return { ok: false, why: 'Gradi 11–20 nel post-finale' };
    const c = buildingCost(g), m = this.s.materials;
    const ok = this.s.coins >= c.coins && m.legno >= c.legno && m.ferro >= c.ferro && m.cristalli >= c.cristalli;
    return { ok, cost: c, why: ok ? '' : 'Risorse insufficienti' };
  }
  upgradeBuilding(id) {
    const r = this.canUpgrade(id); if (!r.ok) return false;
    const c = r.cost, m = this.s.materials;
    this.s.coins -= c.coins; m.legno -= c.legno; m.ferro -= c.ferro; m.cristalli -= c.cristalli;
    this.s.city[id]++;
    this.addXp(60 * this.s.city[id], 'Città');
    this.save(); return true;
  }
}
