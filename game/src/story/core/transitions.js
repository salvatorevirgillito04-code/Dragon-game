// Macchine a stati consentite.
// Missione: locked → available (derivato dalle condizioni, mai salvato) · available → active · active → available (abbandono)
//           active → completed. Da completed non si esce (la ripetizione futura sarà un nuovo "run", non una transizione).
// Passo:    enter → run · run → done | failed · failed → enter (ripetizione del passo o ritorno al checkpoint).
export const MISSION_TRANSITIONS = { locked: [], available: ['active'], active: ['available', 'completed'], completed: [] };
export const STEP_TRANSITIONS = { enter: ['run'], run: ['done', 'failed'], failed: ['enter'], done: [] };

export const canTransition = (table, from, to) => !!table[from]?.includes(to);
export function assertTransition(table, from, to, what = '') {
  if (!canTransition(table, from, to)) throw new Error(`Transizione non consentita${what ? ` (${what})` : ''}: ${from} → ${to}`);
}
