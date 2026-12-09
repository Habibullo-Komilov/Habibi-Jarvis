// Morgen-Routine, Erinnerungen/Fristen und Briefe-Hilfe (0.10.0)
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { DAY, isReminderQuestion, parseLocal, ReminderStore, remindersForPrompt, whenText } from '../src/main/reminders';
import {
  isLetterRequest,
  isMorningRequest,
  LETTER_TYPES,
  letterInstructions,
  letterMessage,
  MORNING_PROMPT,
  morningInstructions,
  shouldAutoMorning
} from '../src/shared/routines';
import { extractActions, validateAction } from '../src/shared/actions';
import { actionInstructions } from '../src/main/google';
import { documentToText } from '../src/main/providers/gemini';

const dirs: string[] = [];
function tmp() {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'jarvis-rem-'));
  dirs.push(d);
  return d;
}
afterEach(() => {
  for (const d of dirs.splice(0)) fs.rmSync(d, { recursive: true, force: true });
});

describe('Erinnerungen', () => {
  const now = new Date(2026, 10, 24, 10, 0).getTime();

  it('speichert, sortiert und überlebt einen Neustart', () => {
    const dir = tmp();
    const a = new ReminderStore(dir);
    a.add('Später', now + 3 * DAY, 'erinnerung', now);
    a.add('Früher', now + DAY, 'erinnerung', now);
    const b = new ReminderStore(dir); // neu geladen
    expect(b.upcoming(now).map((r) => r.text)).toEqual(['Früher', 'Später']);
  });

  it('meldet fällige Erinnerungen genau einmal', () => {
    const s = new ReminderStore(tmp());
    s.add('Mama anrufen', now + 60_000, 'erinnerung', now);
    expect(s.takeDue(now)).toHaveLength(0);
    const due = s.takeDue(now + 61_000);
    expect(due).toHaveLength(1);
    expect(due[0].early).toBe(false);
    expect(s.takeDue(now + 120_000)).toHaveLength(0);
  });

  it('Frist: Vorwarnung einen Tag vorher, dann am Tag selbst', () => {
    const s = new ReminderStore(tmp());
    const due = now + 3 * DAY;
    s.add('Steuererklärung abgeben', due, 'frist', now);
    expect(s.takeDue(now + DAY)).toHaveLength(0);
    const pre = s.takeDue(due - DAY + 1000);
    expect(pre).toHaveLength(1);
    expect(pre[0].early).toBe(true);
    expect(s.takeDue(due - 1000)).toHaveLength(0);
    const fin = s.takeDue(due + 1000);
    expect(fin).toHaveLength(1);
    expect(fin[0].early).toBe(false);
  });

  it('Frist in weniger als einem Tag: keine verspätete Vorwarnung', () => {
    const s = new ReminderStore(tmp());
    s.add('Heute noch zahlen', now + 3600_000, 'frist', now);
    expect(s.takeDue(now + 60_000)).toHaveLength(0);
  });

  it('erledigt und gelöscht verschwinden aus der Liste', () => {
    const s = new ReminderStore(tmp());
    const a = s.add('A', now + DAY, 'erinnerung', now);
    const b = s.add('B', now + DAY, 'erinnerung', now);
    s.update(a.id, { done: true });
    s.remove(b.id);
    expect(s.upcoming(now)).toHaveLength(0);
    expect(s.takeDue(now + 2 * DAY)).toHaveLength(0);
  });

  it('kaputte Datei → leere Liste statt Absturz', () => {
    const dir = tmp();
    fs.writeFileSync(path.join(dir, 'reminders.json'), '{kaputt');
    expect(new ReminderStore(dir).all()).toEqual([]);
  });

  it('parseLocal: Ortszeit, nur Datum = 9 Uhr, Unsinn = NaN', () => {
    expect(parseLocal('2026-12-01T14:30')).toBe(new Date(2026, 11, 1, 14, 30).getTime());
    expect(parseLocal('2026-12-01')).toBe(new Date(2026, 11, 1, 9, 0).getTime());
    expect(parseLocal('morgen')).toBeNaN();
  });

  it('whenText und Prompt-Liste', () => {
    expect(whenText(now + 3600_000, now)).toBe('heute 11:00');
    expect(whenText(now + DAY, now)).toBe('morgen 10:00');
    const list = new ReminderStore(tmp());
    list.add('Miete', now - 3600_000, 'frist', now - DAY * 3);
    const txt = remindersForPrompt(list.upcoming(now), now);
    expect(txt).toContain('FRIST');
    expect(txt).toContain('ÜBERFÄLLIG');
    expect(remindersForPrompt([], now)).toContain('keine offenen');
  });

  it('erkennt Fragen nach Erinnerungen', () => {
    expect(isReminderQuestion('Erinnere mich morgen um 8 an den Arzt')).toBe(true);
    expect(isReminderQuestion('Welche Fristen habe ich?')).toBe(true);
    expect(isReminderQuestion('Wie spät ist es?')).toBe(false);
  });
});

describe('Erinnerung als Vorschlag', () => {
  it('gültige Erinnerung wird erkannt, Frist-Flag nur bei true', () => {
    expect(validateAction({ typ: 'erinnerung', text: 'Arzt', wann: '2026-12-01T08:00' })).toEqual({
      typ: 'erinnerung',
      text: 'Arzt',
      wann: '2026-12-01T08:00',
      frist: false
    });
    expect(validateAction({ typ: 'erinnerung', text: 'Zahlen', wann: '2026-12-01', frist: 'ja' })).toMatchObject({ frist: false });
    expect(validateAction({ typ: 'erinnerung', text: 'Zahlen', wann: '2026-12-01', frist: true })).toMatchObject({ frist: true });
  });

  it('ungültige Erinnerungen werden verworfen', () => {
    expect(validateAction({ typ: 'erinnerung', text: '', wann: '2026-12-01' })).toBeNull();
    expect(validateAction({ typ: 'erinnerung', text: 'X', wann: 'nächsten Montag' })).toBeNull();
  });

  it('Block in einer Antwort → Karte, Text ohne Block', () => {
    const r = extractActions('Ich habe die Frist vorbereitet.\n```jarvis-aktion\n{"typ":"erinnerung","text":"Widerspruch einlegen","wann":"2026-12-15","frist":true}\n```');
    expect(r.actions).toHaveLength(1);
    expect(r.clean).toBe('Ich habe die Frist vorbereitet.');
  });

  it('Anleitung: ohne Google nur Erinnerungen, mit Google alles', () => {
    const no = actionInstructions(new Date(2026, 10, 24), false);
    expect(no).toContain('"typ":"erinnerung"');
    expect(no).not.toContain('"typ":"email"');
    const yes = actionInstructions(new Date(2026, 10, 24), true);
    expect(yes).toContain('"typ":"email"');
    expect(yes).toContain('"typ":"termin"');
    expect(yes).toContain('"typ":"erinnerung"');
  });
});

describe('Morgen-Routine', () => {
  it('erkennt Morgen-Wünsche', () => {
    expect(isMorningRequest(MORNING_PROMPT)).toBe(true);
    expect(isMorningRequest('Was steht heute an?')).toBe(true);
    expect(isMorningRequest('Wie wird das Wetter morgen?')).toBe(false);
  });

  it('automatisch nur morgens und einmal pro Tag', () => {
    const am = new Date(2026, 10, 24, 7, 30);
    expect(shouldAutoMorning(null, am)).toBe(true);
    expect(shouldAutoMorning(am.toDateString(), am)).toBe(false);
    expect(shouldAutoMorning(new Date(2026, 10, 23).toDateString(), am)).toBe(true);
    expect(shouldAutoMorning(null, new Date(2026, 10, 24, 4, 59))).toBe(false);
    expect(shouldAutoMorning(null, new Date(2026, 10, 24, 11, 0))).toBe(false);
  });

  it('Anleitung nennt Wetter, Termine, Mails und Fristen', () => {
    const t = morningInstructions();
    for (const w of ['Wetter', 'Termine', 'Mails', 'Fristen']) expect(t).toContain(w);
  });
});

describe('Briefe-Hilfe', () => {
  it('erkennt Brief-Anfragen', () => {
    expect(isLetterRequest(letterMessage('Bescheid.pdf', 'Sehr geehrter Herr …'))).toBe(true);
    expect(isLetterRequest('Kannst du mir diesen Brief vom Jobcenter einfach erklären?')).toBe(true);
    expect(isLetterRequest('Wie spät ist es?')).toBe(false);
    expect(isLetterRequest(MORNING_PROMPT)).toBe(false); // „Briefing“ ist kein Brief
    expect(isLetterRequest('Ich habe einen Brief bekommen')).toBe(true);
  });

  it('Nachricht enthält Name und Text, Anleitung die Struktur', () => {
    const m = letterMessage('Mahnung.pdf', 'Bitte zahlen Sie 20 €');
    expect(m).toContain('Mahnung.pdf');
    expect(m).toContain('Bitte zahlen Sie 20 €');
    const t = letterInstructions();
    expect(t).toContain('Einfach erklärt');
    expect(t).toContain('frist');
  });

  it('nur erlaubte Dateitypen', () => {
    expect(LETTER_TYPES['.pdf']).toBe('application/pdf');
    expect(LETTER_TYPES['.jpg']).toBe('image/jpeg');
    expect(LETTER_TYPES['.exe']).toBeUndefined();
  });

  it('documentToText schickt das Dokument an Gemini und liefert den Text', async () => {
    let sent: any = null;
    let headers: any = null;
    const fetchFn = async (_url: any, init: any) => {
      sent = JSON.parse(init.body);
      headers = init.headers;
      return new Response(JSON.stringify({ steps: [{ type: 'model_output', content: [{ type: 'text', text: 'Sehr geehrter Herr K.' }] }] }), { status: 200 });
    };
    const text = await documentToText(fetchFn as any, 'TESTKEY', 'gemini-test', new Uint8Array([1, 2, 3]), 'application/pdf');
    expect(text).toBe('Sehr geehrter Herr K.');
    expect(sent.store).toBe(false);
    expect(sent.input[0].content[0]).toMatchObject({ type: 'document', mime_type: 'application/pdf', data: 'AQID' });
    expect(headers['x-goog-api-key']).toBe('TESTKEY');
  });

  it('documentToText: Fotos als Bild, Fehler verständlich', async () => {
    let sent: any = null;
    const ok = async (_u: any, init: any) => {
      sent = JSON.parse(init.body);
      return new Response(JSON.stringify({ steps: [{ type: 'model_output', content: [{ type: 'text', text: 'x' }] }] }), { status: 200 });
    };
    await documentToText(ok as any, 'K', 'm', new Uint8Array([1]), 'image/jpeg');
    expect(sent.input[0].content[0].type).toBe('image');
    const bad = async () => new Response('{"error":{"code":403}}', { status: 403 });
    await expect(documentToText(bad as any, 'K', 'm', new Uint8Array([1]), 'image/png')).rejects.toThrow(/Gemini/);
    const empty = async () => new Response(JSON.stringify({ steps: [] }), { status: 200 });
    await expect(documentToText(empty as any, 'K', 'm', new Uint8Array([1]), 'image/png')).rejects.toThrow(/kein Text/);
  });
});

import { EVENING_PROMPT, eveningInstructions, isEveningRequest, shouldAutoEvening } from '../src/shared/routines';
import { doneTodayForPrompt } from '../src/main/reminders';

describe('Abend-Zusammenfassung', () => {
  it('erkennt Abend-Wünsche, nicht aber Morgen-Wünsche', () => {
    expect(isEveningRequest(EVENING_PROMPT)).toBe(true);
    expect(isEveningRequest('Wie war mein Tag?')).toBe(true);
    expect(isEveningRequest('Was steht morgen an?')).toBe(true);
    expect(isEveningRequest(MORNING_PROMPT)).toBe(false);
    expect(isMorningRequest(EVENING_PROMPT)).toBe(false);
    expect(isEveningRequest('Abendessen kochen')).toBe(false);
  });
  it('automatisch nur abends und einmal pro Tag', () => {
    const pm = new Date(2026, 10, 24, 19, 0);
    expect(shouldAutoEvening(null, pm)).toBe(true);
    expect(shouldAutoEvening(pm.toDateString(), pm)).toBe(false);
    expect(shouldAutoEvening(null, new Date(2026, 10, 24, 17, 59))).toBe(false);
    expect(shouldAutoEvening(null, new Date(2026, 10, 24, 23, 0))).toBe(false);
  });
  it('Anleitung: Rückblick, morgen, Wetter, Erinnerungen', () => {
    const t = eveningInstructions();
    for (const w of ['Rückblick', 'morgen', 'Wetter', 'Erinnerungen']) expect(t).toContain(w);
  });
  it('heute erledigte Erinnerungen', () => {
    const now = new Date(2026, 10, 24, 20, 0).getTime();
    const list = [
      { id: 'a', text: 'Tabletten', due: now - 3600_000, kind: 'erinnerung' as const, done: true, createdAt: 0, doneAt: now - 1000 },
      { id: 'b', text: 'Alt', due: now - 3 * DAY, kind: 'erinnerung' as const, done: true, createdAt: 0, doneAt: now - 2 * DAY },
      { id: 'c', text: 'Offen', due: now + DAY, kind: 'erinnerung' as const, done: false, createdAt: 0 }
    ];
    const t = doneTodayForPrompt(list, now);
    expect(t).toContain('Tabletten');
    expect(t).not.toContain('Alt');
    expect(t).not.toContain('Offen');
    expect(doneTodayForPrompt([], now)).toContain('keine');
  });
});
