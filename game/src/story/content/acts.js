// I 12 atti della campagna "Il patto delle ali" (titoli e durate obiettivo in minuti).
export const ACTS = [
  ['La notte delle ali', 45], ["Un'amicizia proibita", 45], ['Il consiglio del Jarl', 50], ['Il diario di Edric', 50],
  ['Selvafonda in fiamme', 50], ['I custodi del gelo', 50], ['La verità di Edric', 45], ["L'isola che cade", 50],
  ["L'alleanza dei draghi", 50], ['La guerra delle catene', 55], ['Il legame spezzato', 50], ['Il patto delle ali', 60],
].map(([title, targetMinutes], i) => ({ id: `act${i + 1}`, n: i + 1, title, targetMinutes }));
