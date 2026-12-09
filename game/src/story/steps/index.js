// Tipi di passo registrati di default (F1.5): i 5 del motore storico, un file per tipo.
// Un nuovo tipo = un nuovo file con { type, validate, enter, update, exit, objective, save, restore, failPolicy }
// passato a createStoryRegistry({ stepTypes }) o registrato con registerStepType: il motore non cambia.
import { rings } from './rings.js';
import { reach } from './reach.js';
import { altitude } from './altitude.js';
import { collect } from './collect.js';
import { destroy } from './destroy.js';

export const LEGACY_STEP_TYPES = [rings, reach, altitude, collect, destroy];
