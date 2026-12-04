// Sistema di livelli 1–100 con un premio a ogni livello.
// Unica fonte di verità: il GDD genera la tabella da questo file (tools/gen-tables.mjs).

export const MAX_LEVEL = 100;
export const MAX_DRAGON_LEVEL = 50;

// PE necessari per passare dal livello L al livello L+1.
// Curva tarata (vedi docs/GDD.md, "Ritmo di progressione"):
//   fine storia principale (~10 h)          → livello ~30
//   storia + secondarie (~25 h)            → livello ~60
//   multigiocatore post-finale (~45 h extra) → livello 100
export function xpToNext(level) {
  if (level >= MAX_LEVEL) return Infinity;
  return Math.round(180 + 42 * Math.pow(level, 1.55));
}

export function totalXpForLevel(level) {
  let t = 0;
  for (let l = 1; l < level; l++) t += xpToNext(l);
  return t;
}

export const DRAGON_SPECIES = [
  { id: 'ombravento', name: 'Ombravento', unlock: 1,  element: 'Ombra',  desc: 'Nero con venature brace. Il più veloce in picchiata, plana senza rumore.', color: 0x1a1a22, accent: 0xb3261e },
  { id: 'scagliamare', name: 'Scagliamare', unlock: 10, element: 'Acqua', desc: 'Nuota e vola. Getto di vapore bollente, si tuffa nei fiumi.', color: 0x1f6f8b, accent: 0x9fe3f0 },
  { id: 'rocciafiamma', name: 'Rocciafiamma', unlock: 20, element: 'Lava', desc: 'Corazzato e lento, sputa magma. Sfonda le torri dell\'Ordine.', color: 0x5a2a1a, accent: 0xff7a1a },
  { id: 'brinala', name: 'Brinala', unlock: 30, element: 'Ghiaccio', desc: 'Ali di cristallo, soffio gelido che congela l\'acqua in piattaforme.', color: 0xcfe8ff, accent: 0x7ab8ff },
  { id: 'fulgorante', name: 'Fulgorante', unlock: 40, element: 'Fulmine', desc: 'Accumula elettricità volando nelle tempeste, scarica a catena.', color: 0x2b2f6b, accent: 0xfff36b },
  { id: 'vesprolume', name: 'Vesprolume', unlock: 50, element: 'Luce', desc: 'Bioluminescente, vede nella nebbia e rivela segreti di notte.', color: 0x1b3b2f, accent: 0x6bffc8 },
  { id: 'cardosilva', name: 'Cardosilva', unlock: 60, element: 'Natura', desc: 'Squame di corteccia: fa ricrescere i boschi bruciati.', color: 0x3b4a1f, accent: 0xc8e66b },
  { id: 'sabbiarco', name: 'Sabbiarco', unlock: 70, element: 'Vento', desc: 'Solleva trombe d\'aria, perfetto per le corse.', color: 0xc9a46b, accent: 0xffffff },
  { id: 'nebulastro', name: 'Nebulastro', unlock: 80, element: 'Stelle', desc: 'Vola solo di notte e sopra il mare di nubi. Rarissimo.', color: 0x2a1446, accent: 0xd38bff },
  { id: 'ytharide', name: 'Ytharide', unlock: 90, element: 'Radice', desc: 'Discendente del Primo Drago. Il più forte di Vaelmar.', color: 0xe8e2cf, accent: 0xffd36b },
];

const COSMETICS = [
  'Mantello Rosso del Faro', 'Sella in cuoio di Corvaldo', 'Pittura di guerra: Fiamme', 'Mantello Blu dei Fiordi',
  'Sella da corsa leggera', 'Pittura: Spirali del Vento', 'Elmo del Faro', 'Mantello Verde di Selvafonda',
  'Finimenti d\'argento', 'Pittura: Stelle Cadenti', 'Mantello di Brina', 'Sella del Domatore',
  'Pittura: Scaglie d\'Oro', 'Mantello Cenere', 'Corona di piume', 'Pittura: Aurora',
];
const MATERIALS = ['legno', 'ferro', 'cristalli'];
const BUILDINGS = ['Sala Grande', 'Stalle dei Draghi', 'Fucina', 'Mercato', 'Torre di Vedetta', 'Porto', 'Nido delle Uova', 'Arena dei Cieli'];

const SPECIAL = {
  15: { title: 'Ala d\'Apprendista', ability: 'Virata Stretta (rollio più rapido)' },
  25: { title: 'Cavaliere del Vento', ability: 'Picchiata Tonante (onda d\'urto all\'atterraggio)' },
  35: { title: 'Custode dei Fiordi', ability: 'Doppio Soffio (due proiettili)' },
  50: { title: 'Signore delle Nubi', ability: 'Fiamma Blu (+50% danno, colore blu)' },
  65: { title: 'Spezzacatene', ability: 'Scudo di Brace (assorbe un colpo ogni 30 s)' },
  75: { title: 'Ala Leggendaria', ability: 'Scia di Fuoco (lascia fiamme dietro di sé)' },
  85: { title: 'Voce della Radice', ability: 'Richiamo del Branco (chiama 2 draghi alleati)' },
  100: { title: 'Leggenda di Vaelmar', ability: 'Forma Ascesa: drago dorato e volo illimitato' },
};

// Premio per aver RAGGIUNTO il livello L (L = 2..100). Deterministico.
export function rewardFor(level) {
  const r = { level, coins: 40 + level * 12, skillPoints: 1, items: [] };
  if (level % 10 === 0) {
    const sp = DRAGON_SPECIES.find((s) => s.unlock === level);
    if (sp) r.items.push({ type: 'egg', id: sp.id, label: `Uovo di ${sp.name}` });
    r.skillPoints += 1;
  } else if (level % 5 === 0) {
    const b = BUILDINGS[(level / 5 - 1) % BUILDINGS.length];
    const tier = 1 + Math.floor(level / 20);
    r.items.push({ type: 'blueprint', id: b, tier, label: `Progetto: ${b} (fino al grado ${Math.min(20, tier * 5)})` });
  } else if (level % 2 === 0) {
    const c = COSMETICS[(level / 2) % COSMETICS.length];
    r.items.push({ type: 'cosmetic', id: c, label: c });
  } else {
    const m = MATERIALS[level % 3];
    const qty = 10 + level * 3;
    r.items.push({ type: 'material', id: m, qty, label: `${qty} ${m}` });
  }
  if (SPECIAL[level]) {
    r.items.push({ type: 'title', id: SPECIAL[level].title, label: `Titolo: ${SPECIAL[level].title}` });
    r.items.push({ type: 'ability', id: SPECIAL[level].ability, label: `Abilità: ${SPECIAL[level].ability}` });
  }
  if (level === 1) r.items = [{ type: 'egg', id: 'ombravento', label: 'Brace, il tuo Ombravento' }];
  return r;
}

// Il drago sale di livello separatamente (1–50).
export function dragonXpToNext(level) {
  if (level >= MAX_DRAGON_LEVEL) return Infinity;
  return Math.round(120 + 30 * Math.pow(level, 1.5));
}

export function dragonStats(level) {
  return {
    speed: 1 + (level - 1) * 0.01,       // +1% velocità per livello
    stamina: 100 * (1 + (level - 1) * 0.02),
    fire: 10 * (1 + (level - 1) * 0.03),
    hp: 100 * (1 + (level - 1) * 0.025),
  };
}

// Edifici della città: grado 1–10 durante la storia, 11–20 nel post-finale.
export const CITY_BUILDINGS = [
  { id: 'sala', name: 'Sala Grande', effect: '+5% PE da tutte le missioni per grado', pos: [-2300, 0, 2050] },
  { id: 'stalle', name: 'Stalle dei Draghi', effect: '+1 drago custodito e +3% PE drago per grado', pos: [-2150, 0, 1900] },
  { id: 'fucina', name: 'Fucina', effect: '+4% danno del soffio per grado', pos: [-2440, 0, 1930] },
  { id: 'mercato', name: 'Mercato', effect: '+6% monete guadagnate per grado', pos: [-2200, 0, 2220] },
  { id: 'torre', name: 'Torre di Vedetta', effect: 'Rivela segreti sulla mappa (raggio +400 m per grado)', pos: [-2480, 0, 2200] },
  { id: 'porto', name: 'Porto', effect: '+3% materiali per grado e nuove rotte commerciali', pos: [-2050, 0, 2300] },
];

export function buildingCost(grade) {
  // costo per passare da grade a grade+1
  return {
    coins: Math.round(150 * Math.pow(grade, 1.6)),
    legno: Math.round(20 * grade * 1.3),
    ferro: Math.round(10 * grade * 1.4),
    cristalli: grade >= 5 ? Math.round(5 * (grade - 4) * 1.5) : 0,
  };
}
export const CITY_MAX_STORY = 10;
export const CITY_MAX = 20;
