// 1.2.0 (Phase 7): Gebetszeiten – offline berechnet für Berlin (Ort änderbar).
// Erinnerung ist standardmäßig AUS und wird nur nach Einschalten aktiv. Keine externen Dienste.
import { useEffect, useMemo, useState } from 'react';
import {
  computePrayerDay,
  formatCountdown,
  nextPrayer,
  type AsrMethod,
  type PrayerMethod,
  type PrayerSettings
} from '../../shared/prayerTimes';
import type { Settings } from '../../shared/types';

interface Props {
  settings: Settings;
  onSave: (patch: Partial<Settings>) => void;
  onClose: () => void;
  say: (t: string) => void;
}

function prayerSettingsOf(s: Settings): PrayerSettings {
  return {
    lat: s.prayerLat,
    lng: s.prayerLng,
    method: s.prayerMethod,
    asr: s.prayerAsr,
    reminderEnabled: s.prayerReminder,
    reminderMinutesBefore: s.prayerReminderMinutes,
    soundEnabled: s.prayerSound
  };
}

const fmt = (d: Date) => d.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });

export function PrayerPanel({ settings, onSave, onClose, say }: Props) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 30000);
    return () => window.clearInterval(id);
  }, []);

  const ps = useMemo(() => prayerSettingsOf(settings), [settings]);
  const day = useMemo(() => computePrayerDay(now, ps), [now, ps]);
  const next = useMemo(() => nextPrayer(now, ps), [now, ps]);

  return (
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal panel" role="dialog" aria-label="Gebetszeiten" style={{ maxWidth: 560, width: '94vw', maxHeight: '92vh', overflowY: 'auto' }}>
        <div className="panel-title">
          🕌 GEBETSZEITEN <span className="hint">offline berechnet · Berlin</span>
          <span className="spacer" />
          <button className="link" onClick={onClose} title="Schließen">
            ✕
          </button>
        </div>

        {next && (
          <div className="card" style={{ padding: 12, marginBottom: 10, textAlign: 'center' }}>
            <div className="hint">Nächstes Gebet</div>
            <div style={{ fontSize: 26, fontWeight: 700 }}>
              {next.prayer.label} · {fmt(next.prayer.time)}
            </div>
            <div className="hint">{formatCountdown(next.inMinutes)}</div>
            <button
              className="btn small"
              style={{ marginTop: 8 }}
              onClick={() => say(`Das nächste Gebet ist ${next.prayer.label} um ${fmt(next.prayer.time)} Uhr, ${formatCountdown(next.inMinutes)}.`)}
            >
              🔊 Vorlesen
            </button>
          </div>
        )}

        <div className="card" style={{ padding: 12, marginBottom: 10 }}>
          {day.times.map((t) => {
            const isNext = next?.prayer.name === t.name && Math.abs(next.prayer.time.getTime() - t.time.getTime()) < 60000;
            const past = t.time.getTime() < now.getTime();
            return (
              <div key={t.name} className="row" style={{ justifyContent: 'space-between', opacity: past && !isNext ? 0.55 : 1, fontWeight: isNext ? 700 : 400 }}>
                <span>
                  {t.label}
                  {isNext ? ' ← als Nächstes' : ''}
                </span>
                <span>{fmt(t.time)}</span>
              </div>
            );
          })}
          {day.approximated && <div className="hint">Hinweis: In dieser Jahreszeit ist die Dämmerung kurz – Fajr/Isha sind ehrlich genähert.</div>}
        </div>

        <div className="card" style={{ padding: 12 }}>
          <div className="row">
            <label className="hint">
              Berechnungsmethode
              <select className="input" value={settings.prayerMethod} onChange={(e) => onSave({ prayerMethod: e.target.value as PrayerMethod })}>
                <option value="MWL">MWL (Muslim World League)</option>
                <option value="Diyanet">Diyanet (Türkei)</option>
                <option value="ISNA">ISNA (Nordamerika)</option>
                <option value="Egypt">Ägypten</option>
              </select>
            </label>
            <label className="hint">
              Asr-Methode
              <select className="input" value={settings.prayerAsr} onChange={(e) => onSave({ prayerAsr: e.target.value as AsrMethod })}>
                <option value="hanafi">Hanafi</option>
                <option value="shafii">Shafi'i</option>
              </select>
            </label>
          </div>
          <div className="row" style={{ marginTop: 8 }}>
            <label className="hint">
              <input type="checkbox" checked={settings.prayerReminder} onChange={(e) => onSave({ prayerReminder: e.target.checked })} /> Sanfte Erinnerung
            </label>
            <label className="hint">
              Minuten vorher
              <input
                className="input"
                type="number"
                min={0}
                max={60}
                value={settings.prayerReminderMinutes}
                onChange={(e) => onSave({ prayerReminderMinutes: Math.max(0, Math.min(60, Number(e.target.value) || 0)) })}
                style={{ width: 70 }}
              />
            </label>
            <label className="hint">
              <input type="checkbox" checked={settings.prayerSound} onChange={(e) => onSave({ prayerSound: e.target.checked })} /> Mit Stimme
            </label>
          </div>
          <div className="row" style={{ marginTop: 8 }}>
            <label className="hint">
              Breitengrad
              <input className="input" type="number" step="0.001" value={settings.prayerLat} onChange={(e) => onSave({ prayerLat: Number(e.target.value) || 52.52 })} style={{ width: 100 }} />
            </label>
            <label className="hint">
              Längengrad
              <input className="input" type="number" step="0.001" value={settings.prayerLng} onChange={(e) => onSave({ prayerLng: Number(e.target.value) || 13.405 })} style={{ width: 100 }} />
            </label>
            <button className="btn small" onClick={() => onSave({ prayerLat: 52.52, prayerLng: 13.405 })}>
              Berlin
            </button>
          </div>
          <div className="hint" style={{ marginTop: 8 }}>
            Alles wird offline auf deinem Laptop berechnet – kein Internet, keine Standort-Verfolgung. Die Erinnerung ist aus, bis du sie einschaltest.
          </div>
        </div>
      </div>
    </div>
  );
}
