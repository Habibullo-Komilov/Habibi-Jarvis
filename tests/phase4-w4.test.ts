// 0.99 (Phase 4, Punkte 12+14): Avatar-Figur (Gesten + Zustandsmaschine) und Geräte finden
// (Befehle, Statustexte, Karten-Link, Handy-Brücke: Standort/Klingeln ehrlich).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  avatarSetSpeaking,
  avatarShowGesture,
  avatarStart,
  avatarTick,
  breathAt,
  gestureForStep,
  isBlinking,
  mouthAt,
  stepNumberFromText
} from '../src/shared/avatar';
import { EMERGENCY_TEXTS } from '../src/shared/emergency';
import {
  agoText,
  cleanDeviceLocation,
  findAnswerText,
  formatDeviceStatus,
  locationFresh,
  mapsLink,
  parseFindCommand,
  RING_OFFLINE_TEXT,
  type DeviceInfo
} from '../src/shared/devices';
import { phoneWebPage } from '../src/shared/phoneWeb';
import { PhoneBridge } from '../src/main/phoneBridge';

describe('Avatar: Gesten zu Notfall-Schritten', () => {
  it('112 anrufen → Telefon', () => {
    const s = EMERGENCY_TEXTS.call112;
    expect(gestureForStep(`${s.title} ${s.spoken}`).gesture).toBe('telefon');
    expect(gestureForStep('Ruf jetzt die 112 an').gesture).toBe('telefon');
  });
  it('Herzdruckmassage/Reanimation → Herz', () => {
    const s = EMERGENCY_TEXTS.cpr;
    expect(gestureForStep(`${s.title} ${s.spoken}`).gesture).toBe('herz');
    expect(gestureForStep('Beginne mit der Reanimation').gesture).toBe('herz');
  });
  it('Warnung schlägt Schritt-Zahl', () => {
    expect(gestureForStep('Schritt 2: Achtung, die Person nicht bewegen').gesture).toBe('warnung');
    expect(gestureForStep('Vorsicht, Gefahr!').gesture).toBe('warnung');
  });
  it('Schritt-Zahl wird erkannt und gezeigt', () => {
    const s = EMERGENCY_TEXTS.location;
    const g = gestureForStep(`${s.title} ${s.spoken}`);
    expect(g.gesture).toBe('schritt');
    expect(g.stepNumber).toBe(2);
    expect(stepNumberFromText('3. Schritt')).toBe(3);
    expect(stepNumberFromText('kein Schritt hier')).toBeUndefined();
  });
  it('Prüfen → Zeigen, Lob → Nicken, Denken/Sprechen/Ruhe', () => {
    expect(gestureForStep(EMERGENCY_TEXTS.breathing.spoken).gesture).toBe('zeigen');
    expect(gestureForStep(EMERGENCY_TEXTS.wait.spoken).gesture).toBe('nicken');
    expect(gestureForStep('Einen Moment', { thinking: true }).gesture).toBe('denken');
    expect(gestureForStep('Ich erkläre es dir', { speaking: true }).gesture).toBe('zeigen');
    expect(gestureForStep('').gesture).toBe('ruhig');
  });
});

describe('Avatar: Zustandsmaschine', () => {
  it('idle → speaking → idle', () => {
    let st = avatarStart();
    expect(st.mode).toBe('idle');
    st = avatarSetSpeaking(st, true, 1000);
    expect(st.mode).toBe('speaking');
    st = avatarSetSpeaking(st, false, 2000);
    expect(st.mode).toBe('idle');
  });
  it('Geste läuft zeitlich begrenzt und fällt zurück', () => {
    let st = avatarShowGesture(avatarStart(), 'telefon', 1000);
    expect(st.mode).toBe('gesture');
    expect(avatarTick(st, 2000).mode).toBe('gesture');
    st = avatarTick(st, 1000 + 8001);
    expect(st.mode).toBe('idle');
    expect(st.gesture).toBe('ruhig');
  });
  it('Sprechen während einer Geste behält die Geste', () => {
    let st = avatarShowGesture(avatarStart(), 'herz', 1000);
    st = avatarSetSpeaking(st, true, 1500);
    expect(st.mode).toBe('gesture');
    expect(st.speaking).toBe(true);
    st = avatarTick(st, 1000 + 8001);
    expect(st.mode).toBe('speaking');
  });
  it('Blinzeln/Atmen/Mund sind begrenzte Animationen', () => {
    expect(isBlinking(50)).toBe(true);
    expect(isBlinking(1000)).toBe(false);
    expect(Math.abs(breathAt(1234))).toBeLessThanOrEqual(1);
    expect(mouthAt(500, false)).toBe(0);
    expect(mouthAt(500, true)).toBeGreaterThan(0);
    expect(mouthAt(500, true)).toBeLessThanOrEqual(1);
  });
});

describe('Geräte: Befehle erkennen', () => {
  it('Finden-Befehle', () => {
    expect(parseFindCommand('Finde mein Handy')).toEqual({ kind: 'find', device: 'handy' });
    expect(parseFindCommand('Wo ist mein Handy?')).toEqual({ kind: 'find', device: 'handy' });
    expect(parseFindCommand('Jarvis, wo ist mein Laptop')).toEqual({ kind: 'find', device: 'laptop' });
    expect(parseFindCommand('Such mein Handy bitte')).toEqual({ kind: 'find', device: 'handy' });
  });
  it('Klingeln-Befehle', () => {
    expect(parseFindCommand('Lass mein Handy klingeln')).toEqual({ kind: 'ring', device: 'handy' });
    expect(parseFindCommand('Lass meinen Laptop klingeln')).toEqual({ kind: 'ring', device: 'laptop' });
  });
  it('Fremde Sätze bleiben null', () => {
    expect(parseFindCommand('Wie ist das Wetter?')).toBeNull();
    expect(parseFindCommand('Wo war ich gestern?')).toBeNull();
    expect(parseFindCommand('')).toBeNull();
  });
});

describe('Geräte: Status, Standort, Karten-Link', () => {
  const now = new Date(2026, 11, 8, 21, 35).getTime();
  const phone = (locAt?: number): DeviceInfo => ({
    id: 'x',
    kind: 'handy',
    name: 'Mein Handy',
    lastSeen: now - 5 * 60_000,
    connected: true,
    ...(locAt ? { location: { lat: 52.1037, lon: 9.7319, at: locAt, accuracy: 12 } } : {})
  });
  it('frischer Standort', () => {
    const d = phone(now - 5 * 60_000);
    expect(locationFresh(d.location, now)).toBe(true);
    const t = formatDeviceStatus(d, now);
    expect(t).toContain('vor 5 Minuten');
    expect(t).toContain('Standort von 21:30 Uhr');
    expect(t).not.toContain('alter Standort');
  });
  it('alter Standort wird ehrlich gekennzeichnet', () => {
    const d = phone(now - 2 * 3600_000);
    expect(locationFresh(d.location, now)).toBe(false);
    expect(formatDeviceStatus(d, now)).toContain('alter Standort');
    expect(findAnswerText(d, now)).toContain('mit Vorsicht');
  });
  it('ohne Standort: ehrlicher Hinweis statt erfundener Ort', () => {
    expect(formatDeviceStatus(phone(), now)).toContain('kein Standort bekannt');
  });
  it('Karten-Link ohne Schlüssel', () => {
    const link = mapsLink({ lat: 52.1037, lon: 9.7319, at: now });
    expect(link).toContain('openstreetmap.org');
    expect(link).toContain('52.1037');
    expect(findAnswerText(phone(now), now)).toContain(link);
  });
  it('Standort säubern', () => {
    expect(cleanDeviceLocation({ lat: 52.1, lon: 9.7, accuracy: 9.6 }, now)).toMatchObject({ lat: 52.1, lon: 9.7, accuracy: 10, at: now });
    expect(cleanDeviceLocation({ lat: 999, lon: 9.7 }, now)).toBeNull();
    expect(cleanDeviceLocation({ lat: 0, lon: 0 }, now)).toBeNull();
    expect(cleanDeviceLocation(null, now)).toBeNull();
  });
  it('Zeittexte', () => {
    expect(agoText(now - 30_000, now)).toBe('gerade eben');
    expect(agoText(now - 3600_000, now)).toBe('vor 1 Stunde');
    expect(agoText(0, now)).toBe('noch nie');
  });
});

describe('Geräte: Handy-Seite und Brücke', () => {
  it('Handy-Seite hat Geräte-Bereich mit ehrlichen Hinweisen', () => {
    const html = phoneWebPage('n1');
    expect(html).toContain('Geräte finden');
    expect(html).toContain('Standort teilen');
    expect(html).toContain('Laptop klingeln lassen');
    expect(html).toContain('/web/poll');
    expect(html).toContain('nur, solange diese Seite im Browser offen ist');
  });

  it('Standort melden, Klingeln ehrlich (erst nach Poll), Laptop klingeln lassen', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'jarvis-devices-'));
    const bridge = new PhoneBridge(() => dir, () => undefined, () => true, '9.9.9', '127.0.0.1', 0);
    const locations: string[] = [];
    let laptopRang = '';
    bridge.onLocation = (id, loc) => locations.push(`${id}:${loc.lat},${loc.lon}`);
    bridge.onRingLaptop = (name) => (laptopRang = name);
    await bridge.start();
    try {
      const base = `http://127.0.0.1:${bridge.boundPort}`;
      const post = async (url: string, body: unknown, token?: string) =>
        (await fetch(`${base}${url}`, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: JSON.stringify(body) })).json();
      const code = bridge.newCode().code!;
      const pair = await post('/web/pair', { code, device: 'Pixel' });
      expect(pair.ok).toBe(true);
      const token = pair.token as string;
      const devId = bridge.devices()[0].id;

      // Ehrlich: ohne aktives Poll kann das Handy nicht klingeln
      expect(bridge.ringPhone()).toEqual({ ok: false, text: RING_OFFLINE_TEXT });

      // Standort ohne Schlüssel geht nicht, mit Schlüssel schon
      expect((await post('/web/location', { lat: 52.1, lon: 9.7 })).error).toBeTruthy();
      expect((await post('/web/location', { lat: 52.1037, lon: 9.7319, accuracy: 12 }, token)).ok).toBe(true);
      expect(bridge.deviceLocation(devId)).toMatchObject({ lat: 52.1037, lon: 9.7319 });
      expect(locations).toHaveLength(1);

      // Poll macht das Handy „verbunden“, danach geht Klingeln und kommt beim Poll an
      const p1 = await post('/web/poll', {}, token);
      expect(p1.ring).toBe(false);
      expect(p1.laptop.connected).toBe(true);
      expect(bridge.isDeviceActive(devId)).toBe(true);
      expect(bridge.ringPhone().ok).toBe(true);
      expect((await post('/web/poll', {}, token)).ring).toBe(true);
      await post('/web/ringAck', {}, token);
      expect((await post('/web/poll', {}, token)).ring).toBe(false);

      // Laptop vom Handy aus klingeln lassen
      const rl = await post('/web/ringLaptop', {}, token);
      expect(rl.ok).toBe(true);
      expect(laptopRang).toBe('Pixel');
    } finally {
      bridge.stop();
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});
