// Laboratorio di prova F1.6 (SOLO con ?dev=chars, mai nell'APK): una missione tecnica nel nuovo motore,
// con registro, stato e salvataggi propri. Isolamento dal gioco normale:
//  · registro: devlab/content.js (non il manifest del gioco) + il tipo di passo "talk";
//  · salvataggi: un SaveManager proprio su un archivio con prefisso (devlab/storage.js), persistente tra i riavvii;
//  · ricompense e flag: nello stato di gioco DEL LABORATORIO (GameState separato), mai in quello della partita;
//  · dialoghi: si legge solo il registro delle conversazioni (talklog.js); nessun effetto dei dialoghi.
// Stesso motore della partita: Director + storyhost (commit atomici, ledger, checkpoint, riparazione all'avvio).
import { createStoryRegistry, Director } from '../story/index.js';
import { talk } from '../story/steps/talk.js';
import { SaveManager } from '../save/saveManager.js';
import { adoptStoryAuthority } from '../save/authority.js';
import { createStoryHost } from '../storyhost.js';
import { GameState, newState } from '../state.js';
import { labManifest, LAB_MISSION, LAB_VERSION } from './content.js';
import { createTalkLog } from './talklog.js';

export const labDefaults = () => ({ ...newState(), active: null });
export function createLabRegistry(h) { return createStoryRegistry({ manifest: labManifest(h), stepTypes: [talk] }); }

export class Lab {
  // storage: archivio GIÀ isolato (prefixedStorage) oppure null (solo memoria) · h: altezza del terreno
  // hooks: { toast(t, x, kind), sound(name) } · view: segnalini (come questsys) · talkLog: registro delle conversazioni
  constructor({ storage, h, hooks = {}, view = null, talkLog = createTalkLog(), app = 'dev', retryMs = 0, now = () => Date.now() }) {
    this.hooks = hooks; this.view = view; this.talk = talkLog; this.pos = { x: 0, y: 0, z: 0 }; this.time = 0;
    const { registry, report } = createLabRegistry(h);
    if (report.errors.length) throw new Error(`laboratorio: contenuti non validi: ${report.errors.join('; ')}`);
    this.reg = registry; this.report = report;
    this.saves = new SaveManager({ storage, defaults: labDefaults, contentVersion: LAB_VERSION, app, now });
    let boot = this.saves.load();
    // archivio di prova danneggiato: nessuna scelta da fare qui, si prosegue senza salvare (i dati restano intatti)
    if (boot.status === 'needsChoice') boot = this.saves.resolve('cancel');
    this.bootStatus = boot.status;
    this.gs = new GameState(() => {}, this.saves, boot);
    const b = adoptStoryAuthority(this.gs.s, this.gs.story, this.reg);
    this.gs.s = b.game; this.gs.story = b.story;
    this.host = createStoryHost({
      gs: this.gs, saves: this.saves, retryMs, now,
      onFail: (f) => { this.failures = (this.failures || 0) + 1; this.lastFailure = f; },
      onReward: (d) => this._toast('Completata', `+${d.coins} monete di prova`, 'done'),
    });
    this.dir = new Director({ registry: this.reg, port: this._port(), state: this.gs.story, now });
    this.dir.bus.on('stepDone', (e) => { this.hooks.sound?.('pickup'); this._toast('Obiettivo completato', this.reg.step(e.missionId, e.next)?.label || '', 'quest'); });
    this.dir.bus.on('missionStart', () => this._toast('Missione tecnica', this.dir.activeStep()?.label || '', 'quest'));
    this.dir.resume();
  }

  get story() { return this.dir.state; }
  get done() { return this.story.completed.includes(LAB_MISSION); }
  get active() { return this.story.active; }
  objective() { return this.active ? this.dir.objective() : null; }

  // Avvia la missione tecnica se non è già in corso o completata (una sola volta: completata resta completata)
  start() { if (this.done || this.active) return false; return this.dir.start(LAB_MISSION); }
  update(dt, pos) { this.time += dt; this.pos = pos; this.view?.tick?.(dt, this.time); if (this.active) this.dir.update(dt); }
  playerDown() { return this.dir.playerDown(); }

  _toast(t, x, k) { this.hooks.toast?.(`[prova] ${t}`, x, k); }
  _port() {
    return {
      commit: (res) => this.host.commit(res),
      playerPos: () => this.pos,
      sound: (n) => this.hooks.sound?.(n),
      toast: (t, x, k) => this._toast(t, x, k),
      marker: this.view,
      talk: this.talk,
    };
  }
}
