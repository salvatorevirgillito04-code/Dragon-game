// Personaggi principali: solo identità. Modelli (anche provvisori) e posizioni arrivano in F1.3.
export const CHARACTERS = [
  ['arin', 'Arin', 'Protagonista'],
  ['brace', 'Brace', 'Ombravento'],
  ['dagna', 'Dagna Ferrospina', 'Cacciatrice, rivale e poi compagna di volo'],
  ['gunnar', 'Gunnar', 'Fabbro e inventore'],
  ['ilse', 'Ilse', 'Anziana custode delle tradizioni'],
  ['hakon', 'Jarl Hakon Corvo', 'Capo di Corvaldo'],
  ['edric', 'Edric', 'Padre scomparso di Arin'],
  ['seren', 'Seren Vaul', "Gran Maestro dell'Ordine della Catena Muta"],
  ['morven', 'Morven', 'Cacciatore di draghi'],
  ['ytharis', 'Ytharis', 'Il Primo Drago'],
].map(([id, name, role]) => ({ id, name, role }));
