// Punto di ingresso del nucleo narrativo. Non importato dal gioco fino a F1.5.
import { Registry } from './core/registry.js';
import { validateContent } from './core/validate.js';
import { MANIFEST } from './content/manifest.js';

export function createStoryRegistry({ manifest = MANIFEST, stepTypes = [], extraPacks = [] } = {}) {
  const reg = new Registry().load(manifest);
  for (const p of extraPacks) reg.loadPack(p);
  for (const t of stepTypes) reg.registerStepType(t);
  return { registry: reg, report: validateContent(reg) };
}
export { Director } from './core/director.js';
export { createStoryState, deserializeStory, serializeStory, STORY_SCHEMA } from './core/state.js';
export { repairStory } from './core/repair.js';
export { capabilities, CAP_FLAGS } from './core/capabilities.js';
