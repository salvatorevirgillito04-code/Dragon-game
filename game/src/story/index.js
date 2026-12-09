// Punto di ingresso del nucleo narrativo. Dal F1.5 il gioco lo usa tramite questsys.js (adattatore sul director).
import { Registry } from './core/registry.js';
import { validateContent } from './core/validate.js';
import { MANIFEST } from './content/manifest.js';
import { LEGACY_STEP_TYPES } from './steps/index.js';

// I 5 tipi storici (rings, reach, altitude, collect, destroy) sono sempre registrati; stepTypes = tipi aggiuntivi.
export function createStoryRegistry({ manifest = MANIFEST, stepTypes = [], extraPacks = [] } = {}) {
  const reg = new Registry().load(manifest);
  for (const p of extraPacks) reg.loadPack(p);
  for (const t of [...LEGACY_STEP_TYPES, ...stepTypes]) reg.registerStepType(t);
  return { registry: reg, report: validateContent(reg) };
}
export { Director } from './core/director.js';
export { createStoryState, deserializeStory, serializeStory, STORY_SCHEMA } from './core/state.js';
export { repairStory } from './core/repair.js';
export { capabilities, CAP_FLAGS } from './core/capabilities.js';
export { LEGACY_STEP_TYPES };
