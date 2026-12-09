// Registro delle conversazioni (F1.6, laboratorio di prova): riceve le notifiche di sola lettura della sessione
// dei dialoghi (apertura e chiusura) e risponde al passo "Parla". Nessuna scrittura nello stato narrativo.
// Ogni apertura e ogni conclusione normale ricevono un numero crescente: il passo conta solo le conversazioni
// APERTE dopo il suo ingresso (mark) e concluse normalmente (reason 'finito').
export function createTalkLog() {
  let seq = 0;
  const open = new Map(); // charId → { seq, dialogueId }
  const done = [];        // { opened, seq, charId, dialogueId }
  return {
    done,
    mark: () => seq,
    opened({ charId, dialogueId }) { open.set(charId, { seq: ++seq, dialogueId }); },
    closed({ charId, dialogueId, reason }) {
      const o = open.get(charId); open.delete(charId);
      if (reason === 'finito' && o && o.dialogueId === dialogueId) done.push({ opened: o.seq, seq: ++seq, charId, dialogueId });
    },
    finishedSince: (mark, charId, dialogueId) => done.some((e) => e.opened > mark && e.charId === charId && e.dialogueId === dialogueId),
  };
}
