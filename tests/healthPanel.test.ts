import { describe, expect, it } from 'vitest';
import {
  defaultReminderSettings,
  defaultSleepReminderSettings,
  emptyDay,
  habitDefinitions,
  healthSummary,
  nextSleepReminder,
  reminderDue,
  sleepReminderDue,
  toggleHabit,
  weekOverview,
  type HabitDay,
} from '../src/shared/healthPanel';

describe('habitDefinitions', () => {
  it('liefert Schlaf, Bewegung, Wasser, Lernzeit mit Zieltexten', () => {
    const defs = habitDefinitions();
    expect(defs.map((d) => d.id)).toEqual(['schlaf', 'bewegung', 'wasser', 'lernzeit']);
    for (const d of defs) expect(d.targetText.length).toBeGreaterThan(10);
  });

  it('enthält keine Diagnosen oder Gesundheitsversprechen', () => {
    const all = habitDefinitions().map((d) => d.targetText).join(' ');
    expect(all).not.toMatch(/biologisch|diagnose|heilt|garantiert/i);
  });
});

describe('toggleHabit', () => {
  it('schaltet eine Gewohnheit an und wieder aus', () => {
    const day = emptyDay('2026-12-09');
    const on = toggleHabit(day, 'wasser');
    expect(on.done).toContain('wasser');
    const off = toggleHabit(on, 'wasser');
    expect(off.done).not.toContain('wasser');
    expect(day.done).toEqual([]); // Original unverändert
  });

  it('ignoriert unbekannte Gewohnheiten ehrlich', () => {
    const day: HabitDay = { date: '2026-12-09', done: ['schlaf'] };
    const result = toggleHabit(day, 'unbekannt' as never);
    expect(result.done).toEqual(['schlaf']);
  });
});

describe('weekOverview – Woche mit Lücken', () => {
  const week: HabitDay[] = [
    { date: '2026-12-03', done: ['schlaf', 'wasser'] },
    { date: '2026-12-04', done: [] }, // Lücke
    { date: '2026-12-05', done: ['wasser', 'lernzeit'] },
    { date: '2026-12-06', done: [] }, // Lücke
    { date: '2026-12-07', done: ['wasser'] },
    { date: '2026-12-08', done: ['schlaf', 'bewegung', 'wasser', 'lernzeit'] },
    { date: '2026-12-09', done: [] }, // Lücke
  ];

  it('zählt eingetragene und fehlende Tage getrennt', () => {
    const w = weekOverview(week);
    expect(w.trackedDays).toBe(4);
    expect(w.missingDays).toBe(3);
  });

  it('Trefferquote bezieht sich nur auf eingetragene Tage (Lücken ≠ Misserfolg)', () => {
    const w = weekOverview(week);
    const wasser = w.perHabit.find((h) => h.habitId === 'wasser')!;
    expect(wasser.hits).toBe(4);
    expect(wasser.ratePercent).toBe(100);
    expect(wasser.text).toBe('4 von 4 eingetragenen Tagen');
    const bewegung = w.perHabit.find((h) => h.habitId === 'bewegung')!;
    expect(bewegung.ratePercent).toBe(25);
  });

  it('ehrliche Notiz erklärt die Lücken', () => {
    const w = weekOverview(week);
    expect(w.honestNote).toContain('nicht als Misserfolg');
  });

  it('leere Woche: „keine Einträge“, Quote null', () => {
    const w = weekOverview([emptyDay('2026-12-09'), emptyDay('2026-12-08')]);
    expect(w.trackedDays).toBe(0);
    expect(w.perHabit.every((h) => h.ratePercent === null)).toBe(true);
    expect(w.perHabit[0].text).toBe('keine Einträge');
    expect(w.honestNote).toContain('keine Einträge');
  });

  it('kürzt auf 7 Tage', () => {
    const many = Array.from({ length: 10 }, (_, i) => ({ date: `2026-12-${String(i + 1).padStart(2, '0')}`, done: ['schlaf' as const] }));
    expect(weekOverview(many).days).toHaveLength(7);
  });
});

describe('healthSummary', () => {
  it('beschreibt nur Einträge, ohne Gesundheitsversprechen', () => {
    const s = healthSummary([
      { date: '2026-12-08', done: ['wasser', 'lernzeit'] },
      { date: '2026-12-09', done: ['wasser'] },
    ]);
    expect(s).toContain('Wasser');
    expect(s).toContain('keine medizinische Bewertung');
    expect(s).not.toMatch(/gesünder|biologisch|diagnose/i);
  });

  it('leere Woche lädt ehrlich zum Abhaken ein', () => {
    expect(healthSummary([])).toContain('noch keine Gewohnheiten eingetragen');
  });
});

describe('reminderDue – Standard AUS', () => {
  it('Standard ist AUS und erinnert nie', () => {
    const s = defaultReminderSettings();
    expect(s.enabled).toBe(false);
    const r = reminderDue(s, new Date(2026, 11, 9, 21, 0));
    expect(r.due).toBe(false);
    expect(r.reason).toContain('aus (Standard)');
  });

  it('eingeschaltet + Zeit erreicht + offene Gewohnheit → fällig', () => {
    const r = reminderDue(
      { enabled: true, time: '20:00', habits: ['wasser', 'lernzeit'] },
      new Date(2026, 11, 9, 20, 30),
      { date: '2026-12-09', done: ['wasser'] },
    );
    expect(r.due).toBe(true);
    expect(r.text).toContain('Lernzeit');
  });

  it('vor der Zeit nicht fällig; alles abgehakt nicht fällig', () => {
    const early = reminderDue({ enabled: true, time: '20:00', habits: ['wasser'] }, new Date(2026, 11, 9, 19, 0));
    expect(early.due).toBe(false);
    const done = reminderDue(
      { enabled: true, time: '20:00', habits: ['wasser'] },
      new Date(2026, 11, 9, 21, 0),
      { date: '2026-12-09', done: ['wasser'] },
    );
    expect(done.due).toBe(false);
    expect(done.reason).toContain('schon abgehakt');
  });
});

describe('sleepReminderDue – sanfte Schlaf-Erinnerung', () => {
  it('Standard AUS: nie fällig, auch zur eingestellten Uhrzeit', () => {
    expect(defaultSleepReminderSettings().enabled).toBe(false);
    const r = sleepReminderDue(defaultSleepReminderSettings(), new Date(2026, 11, 9, 22, 30));
    expect(r.due).toBe(false);
    expect(r.message).toBeUndefined();
  });

  it('eingeschaltet + Uhrzeit erreicht → fällig mit freundlichem Text', () => {
    const r = sleepReminderDue({ enabled: true, time: '22:30' }, new Date(2026, 11, 9, 22, 30));
    expect(r.due).toBe(true);
    expect(r.message).toContain('Zeit zum Ruhen');
    const later = sleepReminderDue({ enabled: true, time: '22:30' }, new Date(2026, 11, 9, 23, 10));
    expect(later.due).toBe(true);
  });

  it('vor der Uhrzeit nicht fällig', () => {
    expect(sleepReminderDue({ enabled: true, time: '22:30' }, new Date(2026, 11, 9, 22, 0)).due).toBe(false);
  });

  it('bereits erinnert (lastRemindedDate = heute) → nicht erneut', () => {
    const r = sleepReminderDue(
      { enabled: true, time: '22:30', lastRemindedDate: '2026-12-09' },
      new Date(2026, 11, 9, 22, 45),
    );
    expect(r.due).toBe(false);
  });

  it('nach dem Fenster (+60 Min.) nicht mehr fällig – kein Nachholen', () => {
    expect(sleepReminderDue({ enabled: true, time: '22:30' }, new Date(2026, 11, 9, 23, 31)).due).toBe(false);
    expect(sleepReminderDue({ enabled: true, time: '22:30' }, new Date(2026, 11, 10, 2, 0)).due).toBe(false);
  });

  it('Mitternachts-Grenze: 23:30-Fenster läuft bis 00:30 und gehört zum Vorabend', () => {
    // 00:15 Uhr am 10.12. gehört noch zum Abend des 09.12.
    const due = sleepReminderDue(
      { enabled: true, time: '23:30', lastRemindedDate: '2026-12-08' },
      new Date(2026, 11, 10, 0, 15),
    );
    expect(due.due).toBe(true);
    // Wurde am Abend des 09.12. schon erinnert → nach Mitternacht nicht erneut.
    const already = sleepReminderDue(
      { enabled: true, time: '23:30', lastRemindedDate: '2026-12-09' },
      new Date(2026, 11, 10, 0, 15),
    );
    expect(already.due).toBe(false);
    // 00:31 Uhr: Fenster vorbei.
    expect(sleepReminderDue({ enabled: true, time: '23:30' }, new Date(2026, 11, 10, 0, 31)).due).toBe(false);
  });

  it('ungültige Uhrzeit → nicht fällig', () => {
    expect(sleepReminderDue({ enabled: true, time: 'halb elf' }, new Date(2026, 11, 9, 22, 30)).due).toBe(false);
  });
});

describe('nextSleepReminder', () => {
  it('AUS → null', () => {
    expect(nextSleepReminder(defaultSleepReminderSettings(), new Date(2026, 11, 9, 20, 0))).toBeNull();
  });

  it('vor der Uhrzeit → heute zur Uhrzeit', () => {
    const next = nextSleepReminder({ enabled: true, time: '22:30' }, new Date(2026, 11, 9, 20, 0));
    expect(next).not.toBeNull();
    expect(next!.getDate()).toBe(9);
    expect(next!.getHours()).toBe(22);
    expect(next!.getMinutes()).toBe(30);
  });

  it('gerade fällig → jetzt', () => {
    const now = new Date(2026, 11, 9, 22, 40);
    const next = nextSleepReminder({ enabled: true, time: '22:30' }, now);
    expect(next!.getTime()).toBe(now.getTime());
  });

  it('nach dem Fenster → morgen (kein Nachholen)', () => {
    const next = nextSleepReminder({ enabled: true, time: '22:30' }, new Date(2026, 11, 9, 23, 45));
    expect(next!.getDate()).toBe(10);
    expect(next!.getHours()).toBe(22);
    expect(next!.getMinutes()).toBe(30);
  });

  it('heute Abend schon erinnert → morgen', () => {
    const next = nextSleepReminder(
      { enabled: true, time: '22:30', lastRemindedDate: '2026-12-09' },
      new Date(2026, 11, 9, 22, 40),
    );
    expect(next!.getDate()).toBe(10);
  });
});
