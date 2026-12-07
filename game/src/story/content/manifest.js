// Elenco dei pacchetti di contenuto. La versione dei contenuti è separata dalla versione dello schema
// dello stato (core/state.js STORY_SCHEMA). Nuovi atti, personaggi o dialoghi = nuovi pacchetti qui.
import { ACTS } from './acts.js';
import { CHARACTERS } from './characters.js';
import { FLAGS, VARS } from './flags.js';
import { LEGACY_MISSIONS } from './missions/legacy.js';

import { CONTENT_VERSION } from './version.js';

export { CONTENT_VERSION };

export const MANIFEST = {
  contentVersion: CONTENT_VERSION,
  packs: [
    { id: 'base', acts: ACTS, characters: CHARACTERS, flags: FLAGS, vars: VARS, missions: LEGACY_MISSIONS, dialogues: [], cutscenes: [] },
  ],
};
