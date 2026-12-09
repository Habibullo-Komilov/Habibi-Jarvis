// 0.99 (Phase 4, Punkt 10): Mail-Konten-Slots – Ablage in mail-accounts.json (Benutzerordner).
// Hier stehen nur Platzhalter (Name/Status), NIE Tokens – die bleiben im DPAPI-Tresor (secrets.json).
// Für ein echtes zweites Konto braucht es je Slot eine eigene Google-OAuth-Anmeldung (siehe Bericht).
import fs from 'node:fs';
import path from 'node:path';
import { readJsonFile, writeJsonAtomic } from './safeWrite';
import { addMailSlot, cleanMailSlots, removeMailSlot, setActiveMailSlot, type MailAccountSlot } from '../shared/mailAccounts';

export class MailAccountsStore {
  private file: string;
  constructor(dir: string) {
    this.file = path.join(dir, 'mail-accounts.json');
  }

  list(): MailAccountSlot[] {
    try {
      if (!fs.existsSync(this.file)) return [];
      return cleanMailSlots(readJsonFile(this.file));
    } catch {
      return [];
    }
  }

  private save(list: MailAccountSlot[]): MailAccountSlot[] {
    const clean = cleanMailSlots(list);
    writeJsonAtomic(this.file, clean);
    return clean;
  }

  /** Ersten Slot anlegen, falls noch keiner existiert (z. B. das schon verbundene Hauptkonto) */
  seed(first: MailAccountSlot): MailAccountSlot[] {
    const cur = this.list();
    if (cur.length) return cur;
    return this.save([first]);
  }

  add(label: string): MailAccountSlot[] {
    return this.save(addMailSlot(this.list(), label));
  }

  remove(id: string): MailAccountSlot[] {
    return this.save(removeMailSlot(this.list(), id));
  }

  setActive(id: string): MailAccountSlot[] {
    return this.save(setActiveMailSlot(this.list(), id));
  }

  /** 0.99: aktive Slot-ID (oder null, wenn noch kein Slot existiert) */
  activeId(): string | null {
    return this.list().find((s) => s.active)?.id ?? null;
  }

  /** 0.99: Slot nach Google-Anmeldung als verbunden markieren (E-Mail nur Anzeige, Token bleibt im Tresor) */
  markConnected(id: string, email: string | null): MailAccountSlot[] {
    return this.save(
      this.list().map((s) => (s.id === id ? { ...s, connected: !!email, ...(email ? { email } : { email: undefined }) } : s))
    );
  }
}
