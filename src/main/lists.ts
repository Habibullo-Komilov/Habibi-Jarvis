// Aufgaben- und Einkaufsliste – nur lokal (lists.json im App-Datenordner).
import fs from 'node:fs';
import path from 'node:path';
import { joinDe, LIST_LABEL, matchItem, type ListCommand, type ListItem, type ListName } from '../shared/lists';
import { readJsonFile, writeJsonAtomic } from './safeWrite';

export class ListStore {
  private file: string;
  constructor(dir: string) {
    this.file = path.join(dir, 'lists.json');
  }

  all(): ListItem[] {
    try {
      const r = readJsonFile(this.file);
      return Array.isArray(r) ? r : [];
    } catch {
      return [];
    }
  }

  private write(list: ListItem[]) {
    writeJsonAtomic(this.file, list);
  }

  /** Neue Einträge (Doppelte, die noch offen sind, werden übersprungen). Gibt die neu angelegten zurück. */
  add(list: ListName, texts: string[], now = Date.now()): ListItem[] {
    const all = this.all();
    const added: ListItem[] = [];
    for (const raw of texts) {
      const text = raw.trim().slice(0, 120);
      if (!text) continue;
      if (all.some((i) => i.list === list && !i.done && i.text.toLowerCase() === text.toLowerCase())) continue;
      const item: ListItem = { id: Math.random().toString(36).slice(2) + now.toString(36), list, text, done: false, createdAt: now };
      all.push(item);
      added.push(item);
    }
    if (added.length) this.write(all);
    return added;
  }

  setDone(id: string, done: boolean, now = Date.now()) {
    this.write(this.all().map((i) => (i.id === id ? { ...i, done, doneAt: done ? now : undefined } : i)));
  }

  remove(id: string) {
    this.write(this.all().filter((i) => i.id !== id));
  }

  clear(list: ListName, onlyDone: boolean) {
    const before = this.all();
    const after = before.filter((i) => i.list !== list || (onlyDone && !i.done));
    this.write(after);
    return before.length - after.length;
  }

  open(list: ListName) {
    return this.all().filter((i) => i.list === list && !i.done);
  }

  /** Sprachbefehl ausführen → kurze gesprochene Antwort */
  run(cmd: ListCommand, now = Date.now()): string {
    if (cmd.op === 'add') {
      const added = this.add(cmd.list, cmd.items, now);
      const skipped = cmd.items.length - added.length;
      if (!added.length) return `${joinDe(cmd.items)} ${cmd.items.length > 1 ? 'stehen' : 'steht'} schon auf der ${LIST_LABEL[cmd.list]}.`;
      return `Notiert: ${joinDe(added.map((i) => i.text))} auf der ${LIST_LABEL[cmd.list]}.${skipped ? ' Der Rest stand schon drauf.' : ''}`;
    }
    if (cmd.op === 'show') {
      const open = this.open(cmd.list);
      if (!open.length) return `Deine ${LIST_LABEL[cmd.list]} ist leer.`;
      return `Auf deiner ${LIST_LABEL[cmd.list]} ${open.length === 1 ? 'steht' : 'stehen'} ${open.length === 1 ? '' : `${open.length} Dinge: `}${joinDe(open.map((i) => i.text))}.`;
    }
    if (cmd.op === 'clear') {
      const n = this.clear(cmd.list, cmd.onlyDone);
      return n ? `Erledigt: ${n} ${n === 1 ? 'Eintrag' : 'Einträge'} von der ${LIST_LABEL[cmd.list]} entfernt.` : `Da war nichts zu entfernen.`;
    }
    // abhaken / entfernen
    const pool = this.all().filter((i) => !i.done && (!cmd.list || i.list === cmd.list));
    const hit = matchItem(pool, cmd.item);
    if (!hit) return `„${cmd.item}“ habe ich auf ${cmd.list ? `der ${LIST_LABEL[cmd.list]}` : 'deinen Listen'} nicht gefunden.`;
    if (cmd.op === 'remove') {
      this.remove(hit.id);
      return `${hit.text} ist von der ${LIST_LABEL[hit.list]} gestrichen.`;
    }
    this.setDone(hit.id, true, now);
    const rest = this.open(hit.list).length;
    return `${hit.text} ist abgehakt.${rest ? ` Noch ${rest} offen.` : ` Die ${LIST_LABEL[hit.list]} ist damit erledigt.`}`;
  }
}

/** Listen für die KI (bei Fragen und in den Briefings) */
export function listsForPrompt(items: ListItem[], now = Date.now()) {
  const today = new Date(now).toDateString();
  const open = (l: ListName) => items.filter((i) => i.list === l && !i.done).map((i) => i.text);
  const doneToday = items.filter((i) => i.done && i.doneAt && new Date(i.doneAt).toDateString() === today).map((i) => i.text);
  return [
    `Offene Aufgaben (lokale Aufgabenliste): ${open('aufgaben').join('; ') || 'keine'}`,
    `Einkaufsliste: ${open('einkauf').join('; ') || 'leer'}`,
    `Heute abgehakt: ${doneToday.join('; ') || 'nichts'}`
  ].join('\n');
}
