// Bus di eventi minimale, senza dipendenze.
export class Bus {
  constructor() { this.h = new Map(); }
  on(ev, fn) { if (!this.h.has(ev)) this.h.set(ev, new Set()); this.h.get(ev).add(fn); return () => this.off(ev, fn); }
  off(ev, fn) { this.h.get(ev)?.delete(fn); }
  emit(ev, data) { for (const fn of [...(this.h.get(ev) || [])]) fn(data); }
}
