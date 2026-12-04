// Storia principale (12 atti, 36 missioni, ~10 ore) e 60 missioni secondarie (~15 ore).
// Le missioni con "steps" sono già giocabili nel prototipo; le altre sono progettate
// e compaiono nel diario come "in sviluppo".
import { COURSES, FLOATING_ISLANDS, TOWERS, EGGS } from './layout.js';
import { xpToNext } from './progression.js';

// PE di una missione: proporzionali alla durata e al livello atteso del giocatore
// in quel punto della storia (gioco alternato principale/secondarie).
// Ritmo bersaglio: ~2,6 livelli/ora nelle prime 25 ore; l'85% dei PE viene dalle missioni.
export function questXp(minutes, expectedLevel) {
  return Math.round((minutes / 60) * 2.6 * 0.85 * xpToNext(expectedLevel));
}
const actLevel = (act) => 1 + (act - 1) * 5; // atto 1 → liv. 1, atto 12 → liv. 56

const M = (act, n, title, region, minutes, summary, steps) => ({
  id: `m${act}.${n}`, kind: 'main', act, title, region, minutes, summary, steps,
  xp: questXp(minutes, actLevel(act)), coins: 60 + act * 25, dragonXp: 40 + act * 30,
});

export const ACTS = [
  'Ali nella Tempesta', 'Vele Rosse', 'Il Consiglio del Jarl', 'La Mappa del Faro',
  'Selvafonda in Fiamme', 'I Picchi di Gelo', 'La Verità di Edric', "L'Isola che Cade",
  "L'Alleanza", 'Mare di Cenere', 'Il Legame Spezzato', 'La Radice del Cielo',
];

const rocca = FLOATING_ISLANDS[0];

export const MAIN_QUESTS = [
  M(1, 1, 'Primo volo', 'Corvaldo', 12, 'Brace ti accetta in sella per la prima volta. Segui gli anelli di luce attorno al faro di Corvaldo.',
    [{ type: 'rings', points: COURSES.primoVolo, radius: 22, label: 'Attraversa gli anelli' }]),
  M(1, 2, 'Il fiume di Selvafonda', 'Selvafonda', 14, "Rada il fiume a pelo d'acqua e recupera le Scaglie di Luce che Brace ha perso nella tempesta.",
    [{ type: 'reach', pos: [COURSES.fiume[0][0], 60, COURSES.fiume[0][2]], radius: 80, label: 'Raggiungi la sorgente del fiume' },
     { type: 'rings', points: COURSES.fiume, radius: 20, label: 'Vola basso lungo il fiume' },
     { type: 'collect', points: COURSES.scaglie, radius: 18, label: 'Raccogli le Scaglie di Luce' }]),
  M(1, 3, 'Oltre le nuvole', 'Specchio di Nebbia', 15, 'Il diario di bordo parla di una rocca che galleggia sopra il lago. Raggiungila, poi sfonda il mare di nubi.',
    [{ type: 'reach', pos: [rocca.x, rocca.y + 40, rocca.z], radius: 120, label: 'Raggiungi la Rocca Sospesa' },
     { type: 'altitude', y: 1000, label: 'Sali sopra il mare di nubi (1000 m)' }]),
  M(2, 1, 'Vele Rosse', 'Specchio di Nebbia', 16, "Il galeone della Catena Muta pattuglia il lago con le baliste puntate al cielo. Distruggile col soffio di Brace.",
    [{ type: 'destroy', group: 'galleon', label: 'Distruggi le baliste del galeone' }]),
  M(2, 2, 'Il prigioniero di stiva', 'Specchio di Nebbia', 17, 'Nella stiva c\'è una cucciola di Scagliamare in catene. Liberala senza farti vedere dalle vedette.'),
  M(2, 3, 'Il segreto di Corvaldo', 'Corvaldo', 15, 'Dagna Ferrospina ha visto Brace. Sfidala in una corsa: se vinci, tace.'),
  M(3, 1, 'Processo nella Sala Grande', 'Corvaldo', 14, 'Il Jarl Hakon Corvo convoca il villaggio. Le tue scelte di dialogo dividono Corvaldo.'),
  M(3, 2, 'La prova dei Fiordi', 'Corvaldo', 18, 'Dimostra che un drago difende le greggi: respingi un branco selvatico senza ferirlo.'),
  M(3, 3, 'Le prime stalle', 'Corvaldo', 16, 'Costruisci le Stalle dei Draghi: inizia la città dei cavalieri.'),
  M(4, 1, 'Il diario di Edric', 'Brughiere di Vento', 15, 'Nel faro trovi il diario di tuo padre, scomparso in mare: una mappa delle Pietre d\'Aria.'),
  M(4, 2, 'Le rovine del vento', 'Brughiere di Vento', 18, 'Usa le correnti ascensionali per raggiungere un osservatorio sepolto dal vento.'),
  M(4, 3, 'Il primo frammento', 'Brughiere di Vento', 20, 'Il Golem di Basalto custodisce un frammento della Radice del Cielo. Boss.'),
  M(5, 1, "Fumo all'orizzonte", 'Selvafonda', 15, "L'Ordine brucia il bosco per stanare i draghi. Spegni i focolai con i tuffi nel fiume."),
  M(5, 2, 'Salvare il branco', 'Selvafonda', 17, 'Porta in salvo i cuccioli di Cardosilva prima che il fuoco li raggiunga.'),
  M(5, 3, 'Il cacciatore Morven', 'Selvafonda', 20, "Duello aereo contro Morven e la sua arpionatrice volante."),
  M(6, 1, 'La tormenta', 'Picchi di Gelo', 16, 'Visibilità zero: segui il richiamo di Brace tra i picchi.'),
  M(6, 2, 'Il monastero dei Silenti', 'Picchi di Gelo', 19, "Infiltrati nel monastero: l'Ordine scava le Pietre d'Aria dal cuore della montagna."),
  M(6, 3, 'La Regina Bianca', 'Picchi di Gelo', 20, "Libera un'antica Brinala dalle catene: diventa tua alleata."),
  M(7, 1, 'Il navigatore mascherato', 'Brughiere di Vento', 17, 'Insegui il galeone-cielo "Silenzio" tra le correnti.'),
  M(7, 2, 'Padre', 'Mare aperto', 15, "Edric è vivo e guida le navi dell'Ordine: crede che le isole cadranno comunque."),
  M(7, 3, 'La scelta', 'Corvaldo', 14, 'Lasci andare Edric o lo consegni al Jarl? La scelta cambia il finale.'),
  M(8, 1, 'Il tremito', 'Specchio di Nebbia', 17, 'Un\'isola volante precipita: evacua il villaggio dei pescatori prima dell\'impatto.'),
  M(8, 2, 'Sotto la Rocca', 'Specchio di Nebbia', 18, 'Esplora le radici di cristallo che tengono in aria le isole.'),
  M(8, 3, 'La voce di Ytharis', 'Specchio di Nebbia', 15, 'Prima visione del Primo Drago, morente sotto il mare di nubi.'),
  M(9, 1, 'Ambasciatori', 'Tutte', 18, 'Convinci pescatori, montanari ed esuli a unirsi a Corvaldo.'),
  M(9, 2, 'La flotta di Corvaldo', 'Corvaldo', 16, 'Potenzia Porto e Fucina e arma le navi del villaggio.'),
  M(9, 3, 'Il patto di fiamma', 'Corvaldo', 14, 'Cavalieri e draghi giurano insieme: nasce lo Stormo di Corvaldo.'),
  M(10, 1, 'Lo sbarco', 'Mare di Cenere', 18, 'Assalto alla costa vulcanica sotto il tiro delle catapulte.'),
  M(10, 2, 'Le fonderie di catene', 'Mare di Cenere', 19, 'Distruggi le fonderie dove si forgiano le Catene Mute.'),
  M(10, 3, 'Seren Vaul', 'Mare di Cenere', 20, 'Primo scontro col Gran Maestro. Brace viene incatenato.'),
  M(11, 1, 'Senza ali', 'Mare di Cenere', 17, 'A piedi, con Dagna, attraversi la fortezza.'),
  M(11, 2, 'Il canto di Brace', 'Mare di Cenere', 16, 'Spezzi la Catena dall\'interno con il Legame.'),
  M(11, 3, 'La caduta della fortezza', 'Mare di Cenere', 15, 'Fuga in volo tra le esplosioni del vulcano.'),
  M(12, 1, 'Sopra il mare di nubi', 'Radice del Cielo', 20, "Battaglia aerea contro l'intera flotta dell'Ordine."),
  M(12, 2, 'Il cuore di Ytharis', 'Radice del Cielo', 22, 'Scontro finale con Seren Vaul fuso alle Pietre d\'Aria.'),
  M(12, 3, 'Il nuovo canto', 'Radice del Cielo', 14, 'Il Legame di tutti i cavalieri ricostruisce la Radice. Epilogo: inizia l\'Era dei Cieli Aperti.'),
];

// Missioni secondarie ---------------------------------------------------------
const S = (id, cat, title, region, minutes, act, summary, steps, extra = {}) => ({
  id, kind: 'side', cat, title, region, minutes, act, summary, steps,
  xp: questXp(minutes, actLevel(act)), coins: 50 + act * 20, dragonXp: 30 + act * 20, ...extra,
});

export const SIDE_QUESTS = [
  // Corse aeree (10)
  S('s.corsa1', 'Corsa', 'Corsa del Fiordo', 'Corvaldo', 10, 1, 'Batti il tempo lungo la costa di Corvaldo.',
    [{ type: 'rings', points: COURSES.fiordo, radius: 26, timeLimit: 75, label: 'Corsa: 75 secondi' }]),
  S('s.corsa2', 'Corsa', 'Corsa delle Isole', 'Specchio di Nebbia', 12, 2, 'Slalom tra le isole volanti.',
    [{ type: 'rings', points: COURSES.isole, radius: 28, timeLimit: 120, label: 'Corsa: 120 secondi' }]),
  S('s.corsa3', 'Corsa', 'Corsa delle Nubi', 'Specchio di Nebbia', 12, 3, 'Gara sopra il mare di nubi.',
    [{ type: 'altitude', y: 980, label: 'Sali sopra le nubi' },
     { type: 'rings', points: COURSES.nubi, radius: 30, timeLimit: 110, label: 'Corsa: 110 secondi' }]),
  S('s.corsa4', 'Corsa', 'Gola di Selvafonda', 'Selvafonda', 12, 5, 'Corsa nella gola stretta del fiume.'),
  S('s.corsa5', 'Corsa', 'Slalom dei Pinnacoli', 'Brughiere di Vento', 12, 4, 'Tra le guglie di roccia delle brughiere.'),
  S('s.corsa6', 'Corsa', 'Cerchi di Ghiaccio', 'Picchi di Gelo', 14, 6, 'Anelli che si sciolgono: velocità o niente.'),
  S('s.corsa7', 'Corsa', 'Fiume di Lava', 'Mare di Cenere', 14, 10, 'Corsa radente sulle colate laviche.'),
  S('s.corsa8', 'Corsa', 'Notturna delle Lanterne', 'Corvaldo', 12, 7, 'Corsa notturna tra le lanterne della festa.'),
  S('s.corsa9', 'Corsa', 'Gran Premio di Vaelmar', 'Tutte', 25, 11, "Il giro dell'intero arcipelago."),
  S('s.corsa10', 'Corsa', 'La rivincita di Dagna', 'Corvaldo', 12, 8, 'Dagna ora ha un drago: rivincita.'),
  // Collezione e liberazione (2)
  S('s.uova', 'Esplorazione', 'Le Uova Perdute', 'Tutte', 40, 2, 'Dieci uova di drago disperse dalla tempesta. Riportale al Nido.',
    [{ type: 'collect', group: 'eggs', label: 'Trova le uova perdute' }]),
  S('s.torri', 'Liberazione', 'Le torri della Catena', 'Tutte', 35, 2, "Cinque torri di vedetta dell'Ordine controllano i cieli. Abbattile.",
    [{ type: 'destroy', group: 'towers', label: 'Abbatti le torri (5)' }]),
  // Storie di personaggi (20)
  ...[
    ['Nonna Ilse e la vela perduta', 'Corvaldo', 1, 'Recupera la vela ricamata trascinata dal vento.'],
    ['Il pescatore e il serpente', 'Specchio di Nebbia', 2, 'Un drago d\'acqua ruba le reti: è solo affamato.'],
    ['Lettere dal faro', 'Corvaldo', 2, 'Consegna le lettere di Edric mai spedite.'],
    ['Il fabbro senza martello', 'Corvaldo', 3, 'Trova il martello di Gunnar caduto in un crepaccio.'],
    ['La canzone di Sigrun', 'Brughiere di Vento', 4, 'Una bardo cerca le strofe perdute di un canto dei draghi.'],
    ['Il bambino sulla scogliera', 'Corvaldo', 3, 'Salva un bambino bloccato dalla marea.'],
    ['Erbe per la guaritrice', 'Selvafonda', 4, 'Raccogli erbe rare nei punti più alti del bosco.'],
    ['L\'esule della Catena', 'Brughiere di Vento', 5, 'Un disertore dell\'Ordine chiede asilo.'],
    ['La sposa del montanaro', 'Picchi di Gelo', 6, 'Scorta un corteo nuziale tra le valanghe.'],
    ['Il cartografo cieco', 'Brughiere di Vento', 5, 'Descrivigli le terre che sorvoli: disegnerà la mappa.'],
    ['Debiti di gioco', 'Corvaldo', 6, 'Aiuta Olaf a ripagare una scommessa persa contro un drago.'],
    ['Il guardiano del ponte', 'Selvafonda', 5, 'Un vecchio ponte di corda e un troll che non è un troll.'],
    ['Specchi di ghiaccio', 'Picchi di Gelo', 7, 'Rifletti la luce per aprire una cripta.'],
    ['La nave fantasma', 'Mare aperto', 8, 'Una nave alla deriva da vent\'anni con le vele intatte.'],
    ['Il primo cavaliere', 'Brughiere di Vento', 8, 'La tomba del primo umano che cavalcò un drago.'],
    ['Pane per l\'inverno', 'Corvaldo', 7, 'Trasporta il grano dalle fattorie prima della neve.'],
    ['La ragazza delle lanterne', 'Corvaldo', 9, 'Accendi i fari della costa per guidare le navi a casa.'],
    ['Il drago che non vola', 'Selvafonda', 9, 'Un vecchio drago ha paura del cielo: insegnagli di nuovo.'],
    ['Cenere e radici', 'Mare di Cenere', 10, 'Pianta semi di Cardosilva sui campi bruciati.'],
    ['Ultima lettera', 'Corvaldo', 12, 'Dopo il finale: la lettera che Edric ti ha lasciato.'],
  ].map(([t, r, a, s], i) => S(`s.storia${i + 1}`, 'Storia', t, r, 16, a, s)),
  // Caccia e salvataggio draghi (12)
  ...[
    ['Il branco dei fiordi', 'Corvaldo', 2], ['Cuccioli nella rete', 'Selvafonda', 3], ['La Scagliamare ferita', 'Specchio di Nebbia', 3],
    ['Il predatore della nebbia', 'Specchio di Nebbia', 4], ['Il Rocciafiamma testardo', 'Mare di Cenere', 6], ['Ali spezzate', 'Brughiere di Vento', 5],
    ['Il nido sulla guglia', 'Picchi di Gelo', 6], ['Fulmini sul lago', 'Specchio di Nebbia', 8], ['La Brinala smarrita', 'Picchi di Gelo', 7],
    ['La luce sotto il bosco', 'Selvafonda', 9], ['Il colosso di cenere', 'Mare di Cenere', 11], ['Gli ultimi incatenati', 'Tutte', 11],
  ].map(([t, r, a], i) => S(`s.drago${i + 1}`, 'Draghi', t, r, 15, a, 'Trova, calma o libera un drago selvatico; può unirsi alle tue stalle.')),
  // Villaggio e città (8)
  ...[
    ['Legname per Corvaldo', 3], ['Ferro dalle miniere', 4], ['Il mercato delle spezie', 5], ['La torre più alta', 6],
    ['Il porto nuovo', 9], ['Il nido delle uova', 7], ["L'arena dei cieli", 10], ['Festa dei Draghi', 12],
  ].map(([t, a], i) => S(`s.citta${i + 1}`, 'Città', t, 'Corvaldo', 13, a, 'Raccogli materiali e potenzia la città dei cavalieri.')),
  // Esplorazione e leggende (8)
  ...[
    ['Le sette rune del vento', 'Brughiere di Vento', 4], ['Il tempio sommerso', 'Specchio di Nebbia', 5], ['La grotta delle voci', 'Picchi di Gelo', 6],
    ['Il drago di pietra', 'Selvafonda', 6], ["L'occhio del vulcano", 'Mare di Cenere', 10], ['Le stelle cadute', 'Tutte', 8],
    ['Il confine delle nubi', 'Radice del Cielo', 12], ['Il canto più antico', 'Tutte', 12],
  ].map(([t, r, a], i) => S(`s.legenda${i + 1}`, 'Leggenda', t, r, 14, a, 'Segreti dimenticati di Vaelmar.')),
];

export const ALL_QUESTS = [...MAIN_QUESTS, ...SIDE_QUESTS];
export const totalMinutes = (list) => list.reduce((a, q) => a + q.minutes, 0);
