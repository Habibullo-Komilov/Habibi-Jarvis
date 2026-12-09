// 1.3.0 (Phase 8): Gesundheits-Panel – nur Gewohnheiten, keine Diagnosen.
// Schlaf-Erinnerung ist optional und standardmäßig AUS.
import { useEffect, useMemo, useState } from 'react';
import {
  defaultSleepReminderSettings,
  emptyDay,
  habitDefinitions,
  healthSummary,
  nextSleepReminder,
  sleepReminderDue,
  toggleHabit,
  weekOverview,
  type HabitDay,
  type SleepReminderSettings,
} from '../../shared/healthPanel';

function todayKey(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function HealthPanel() {
  const [days, setDays] = useState<HabitDay[]>(() => {
    try {
      const raw = localStorage.getItem('jarvis-health-v1');
      const parsed = raw ? (JSON.parse(raw) as { days?: HabitDay[] }) : null;
      return parsed?.days?.length ? parsed.days : [emptyDay(todayKey())];
    } catch {
      return [emptyDay(todayKey())];
    }
  });
  const [sleep, setSleep] = useState<SleepReminderSettings>(() => {
    try {
      const raw = localStorage.getItem('jarvis-health-v1');
      const parsed = raw ? (JSON.parse(raw) as { sleep?: SleepReminderSettings }) : null;
      return parsed?.sleep ?? defaultSleepReminderSettings();
    } catch {
      return defaultSleepReminderSettings();
    }
  });
  useEffect(() => {
    try {
      localStorage.setItem('jarvis-health-v1', JSON.stringify({ days, sleep }));
    } catch {
      /* Speicher voll – Panel funktioniert trotzdem */
    }
  }, [days, sleep]);

  const today = days.find((d) => d.date === todayKey()) ?? emptyDay(todayKey());
  const week = useMemo(() => weekOverview(days), [days]);
  const summary = useMemo(() => healthSummary(days), [days]);
  const sleepDue = useMemo(() => sleepReminderDue(sleep, new Date()), [sleep]);
  const nextSleep = useMemo(() => nextSleepReminder(sleep, new Date()), [sleep]);

  const toggle = (habitId: (typeof today.done)[number]) => {
    setDays((prev) => {
      const existing = prev.find((d) => d.date === todayKey());
      if (!existing) return [...prev, toggleHabit(emptyDay(todayKey()), habitId)];
      return prev.map((d) => (d.date === todayKey() ? toggleHabit(d, habitId) : d));
    });
  };

  return (
    <div className="card" style={{ padding: 12 }}>
      <h3 style={{ marginTop: 0 }}>🌿 Gewohnheiten</h3>
      <div className="hint">Nur deine Gewohnheiten-Liste – keine medizinische Bewertung, keine Diagnosen. Fehlende Einträge sind kein Misserfolg.</div>

      <h4>Heute abhaken</h4>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
        {habitDefinitions().map((h) => {
          const done = today.done.includes(h.id);
          return (
            <button key={h.id} onClick={() => toggle(h.id)} style={{ textAlign: 'left', opacity: done ? 1 : 0.75 }}>
              {done ? '✅' : '⬜'} {h.icon} {h.label} – <span className="hint">{h.targetText}</span>
            </button>
          );
        })}
      </div>

      <h4>Deine Woche</h4>
      {week.trackedDays === 0 ? (
        <div className="hint">Diese Woche gibt es noch keine Einträge – hake einfach ab, was du geschafft hast.</div>
      ) : (
        <ul style={{ margin: '4px 0', paddingLeft: 18 }}>
          {week.perHabit.map((s) => (
            <li key={s.habitId}>
              {s.label}: {s.text}{s.ratePercent !== null ? ` (${s.ratePercent} %)` : ''}
            </li>
          ))}
        </ul>
      )}
      <div className="hint">{week.honestNote}</div>
      <p>{summary}</p>

      <h4>🌙 Schlaf-Erinnerung</h4>
      <label style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <input
          type="checkbox"
          checked={sleep.enabled}
          onChange={(e) => setSleep((s) => ({ ...s, enabled: e.target.checked }))}
        />
        Schlaf-Erinnerung einschalten
      </label>
      <div className="hint">Standard: AUS. Die Erinnerung kommt nur, wenn du sie einschaltest – einmal pro Abend, freundlich, ohne Wecken und ohne Nachholen.</div>
      {sleep.enabled && (
        <div style={{ marginTop: 8, display: 'flex', alignItems: 'center', gap: 8 }}>
          <label>
            Uhrzeit:{' '}
            <input
              type="time"
              value={sleep.time}
              onChange={(e) => setSleep((s) => ({ ...s, time: e.target.value || s.time }))}
            />
          </label>
          <span className="hint">
            {sleepDue.due
              ? sleepDue.message
              : nextSleep
                ? `Nächste Erinnerung: ${nextSleep.toLocaleString('de-DE', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })} Uhr.`
                : ''}
          </span>
        </div>
      )}
    </div>
  );
}
