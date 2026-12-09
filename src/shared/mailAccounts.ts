// 0.99 (Phase 4, Punkt 10): Mehrere Gmail-Konten vorbereiten – Slot-Logik (rein, testbar).
// Ein Slot ist ein vorbereiteter Konto-Platz (Name + Status). Die echten Anmelde-Tokens bleiben
// im verschlüsselten Tresor (DPAPI) – hier stehen NIE Tokens oder Passwörter.
// Echtes zweites Konto: Alex meldet sich einmal im Browser an (Google-OAuth je Slot).

export interface MailAccountSlot {
  id: string;
  label: string;
  email?: string;
  connected?: boolean;
  active?: boolean;
}

export const MAIL_ACCOUNTS_MAX = 5;

const newSlotId = (now = Date.now()) => 'slot-' + Math.random().toString(36).slice(2, 8) + now.toString(36);

/** Gespeicherte Slots streng prüfen (nur bekannte Felder, genau ein aktiver) */
export function cleanMailSlots(raw: unknown): MailAccountSlot[] {
  if (!Array.isArray(raw)) return [];
  const out: MailAccountSlot[] = [];
  for (const r of raw.slice(0, MAIL_ACCOUNTS_MAX)) {
    if (!r || typeof r !== 'object') continue;
    const o = r as Partial<MailAccountSlot>;
    const label = typeof o.label === 'string' ? o.label.replace(/\s+/g, ' ').trim().slice(0, 40) : '';
    if (!label) continue;
    const slot: MailAccountSlot = {
      id: typeof o.id === 'string' && /^slot-[a-z0-9]{6,24}$/.test(o.id) ? o.id : newSlotId(),
      label
    };
    if (typeof o.email === 'string' && /^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/i.test(o.email.trim())) slot.email = o.email.trim().toLowerCase();
    if (o.connected === true) slot.connected = true;
    out.push(slot);
  }
  // Genau ein aktiver Slot: der erste als aktiv markierte, sonst der erste Slot
  const activeIdx = Math.max(0, (raw as Partial<MailAccountSlot>[]).findIndex((o) => o?.active === true));
  out.forEach((s, i) => {
    if (i === activeIdx) s.active = true;
  });
  return out;
}

/** Slot hinzufügen (neuer Slot wird aktiv, wenn es der erste ist) */
export function addMailSlot(list: MailAccountSlot[], label: string, now = Date.now()): MailAccountSlot[] {
  const clean = label.replace(/\s+/g, ' ').trim().slice(0, 40);
  if (!clean) throw new Error('Bitte einen Namen für das Konto eintragen (z. B. „Arbeit“).');
  if (list.length >= MAIL_ACCOUNTS_MAX) throw new Error(`Höchstens ${MAIL_ACCOUNTS_MAX} Konten sind vorbereitet.`);
  const slot: MailAccountSlot = { id: newSlotId(now), label: clean, ...(list.length === 0 ? { active: true } : {}) };
  return [...list, slot];
}

/** Slot entfernen (wird der aktive entfernt, wird der erste übrige aktiv) */
export function removeMailSlot(list: MailAccountSlot[], id: string): MailAccountSlot[] {
  const next = list.filter((s) => s.id !== id).map((s) => ({ ...s }));
  if (next.length && !next.some((s) => s.active)) next[0].active = true;
  return next;
}

/** Aktiven Slot umschalten */
export function setActiveMailSlot(list: MailAccountSlot[], id: string): MailAccountSlot[] {
  if (!list.some((s) => s.id === id)) throw new Error('Dieses Konto wurde nicht gefunden.');
  return list.map((s) => {
    const copy = { ...s };
    if (s.id === id) copy.active = true;
    else delete copy.active;
    return copy;
  });
}

export function activeMailSlot(list: MailAccountSlot[]): MailAccountSlot | null {
  return list.find((s) => s.active) ?? list[0] ?? null;
}
