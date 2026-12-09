// 0.99 (Phase 4, W3): Tests für Notfall-Bibliothek, Zwei-Hand, Augensteuerung, Diagnose,
// Bahn, Kontakte-Import, Mail-Slots und Live-Sehen.
import { describe, expect, it } from 'vitest';
import { FIRST_AID_GUIDES, guideById, searchGuides } from '../src/shared/firstAid';
import { twoHandGesture } from '../src/shared/cosmosHand';
import { DwellTracker, gazePoint, GAZE_DEFAULT_CALIB } from '../src/renderer/lib/gaze';
import { buildDiagnoseReport } from '../src/shared/diagnose';
import { diffJourney, formatJourney, mapApiJourney, mapDbfDeparture, parseBahnCommand, type BahnJourney } from '../src/shared/bahn';
import { dedupeContacts, parseContactsCsv, parseVCard } from '../src/shared/contacts';
import { addMailSlot, cleanMailSlots, removeMailSlot, setActiveMailSlot } from '../src/shared/mailAccounts';
import { classifyFinding, findExpiryDates, parseLiveSeeCommand, shouldAnnounce } from '../src/shared/liveSee';

describe('Notfall-Bibliothek (Punkte 4+11)', () => {
  it('hat alle 17 Anleitungen (8 Basis + 9 Pflege-Erweiterungen, Hypo/Hyper getrennt)', () => {
    expect(FIRST_AID_GUIDES.length).toBe(17);
    for (const id of ['herzinfarkt', 'schlaganfall', 'bewusstlosigkeit', 'reanimation', 'blutung', 'verbrennung', 'ersticken', 'hypoglykaemie', 'hyperglykaemie', 'anfall', 'anaphylaxie', 'asthma', 'sturz', 'fieber', 'dehydration', 'nasenbluten', 'vergiftung'])
      expect(guideById(id), id).not.toBeNull();
  });
  it('jeder erste Schritt ist der Anruf (112/Giftnotruf/Arzt), jede Anleitung hat Anzeichen, Anruf-Ziel und Beobachtung', () => {
    for (const g of FIRST_AID_GUIDES) {
      expect(g.steps[0].title, g.id).toMatch(/112|Giftnotruf/);
      expect(g.steps[0].text, g.id).toMatch(/112|Giftnotruf/);
      expect(g.signs.length, g.id).toBeGreaterThan(0);
      expect(g.call.length, g.id).toBeGreaterThan(5);
      expect(g.observe.length, g.id).toBeGreaterThan(0);
      expect(g.steps.every((s) => s.voice.length > 5), g.id).toBe(true);
    }
  });
  it('Schlaganfall enthält den FAST-Test (Gesicht/Arm/Sprache/Zeit)', () => {
    const g = guideById('schlaganfall')!;
    const all = g.steps.map((s) => s.title + s.text).join(' ');
    expect(all).toMatch(/Gesicht/);
    expect(all).toMatch(/Arm/);
    expect(all).toMatch(/Sprache/);
    expect(all).toMatch(/Zeit/);
  });
  it('Hypo/Hyper korrekt unterschieden: Traubenzucker nur bei Hypo + ansprechbar', () => {
    const hypo = guideById('hypoglykaemie')!;
    const hyper = guideById('hyperglykaemie')!;
    expect(hypo.steps.map((s) => s.text).join(' ')).toMatch(/Traubenzucker/);
    expect(hypo.steps.map((s) => s.text).join(' ')).toMatch(/ansprechbar/);
    expect(hypo.steps.map((s) => s.text).join(' ')).toMatch(/NICHTS in den Mund|nichts in den Mund/);
    expect(hyper.steps.map((s) => s.text).join(' ')).toMatch(/KEIN Traubenzucker/);
    expect(hyper.steps.map((s) => s.text).join(' ')).toMatch(/Insulin nur nach ärztlicher/);
    expect(hyper.signs.join(' ')).toMatch(/Azeton/);
  });
  it('Suche findet Anleitungen über Anzeichen und Stichworte', () => {
    expect(searchGuides('Diabetes zittern').map((g) => g.id)).toContain('hypoglykaemie');
    expect(searchGuides('gefallen').map((g) => g.id)).toContain('sturz');
    expect(searchGuides('').length).toBe(FIRST_AID_GUIDES.length);
  });
  it('Reanimation: 30:2, AED, nicht aufhören', () => {
    const g = guideById('reanimation')!;
    const all = g.steps.map((s) => s.title + s.text).join(' ');
    expect(all).toMatch(/30/);
    expect(all).toMatch(/AED/);
    expect(all).toMatch(/Nicht aufhören|Weiter drücken/);
  });
});

describe('Zwei-Hand-Geste (Punkt 5)', () => {
  it('Abstand verdoppeln → Zoom 2, Winkel drehen → Drehung', () => {
    const s1 = { x: 0.4, y: 0.5 };
    const s2 = { x: 0.6, y: 0.5 };
    const zoomed = twoHandGesture({ x: 0.3, y: 0.5 }, { x: 0.7, y: 0.5 }, s1, s2);
    expect(zoomed.zoomFactor).toBeCloseTo(2, 5);
    expect(zoomed.rotateRad).toBe(0);
    const rotated = twoHandGesture({ x: 0.5, y: 0.4 }, { x: 0.5, y: 0.6 }, s1, s2);
    expect(rotated.rotateRad).toBeGreaterThan(0.5);
    expect(rotated.zoomFactor).toBe(1);
  });
  it('Totzone: winzige Änderung → neutral; ungültige Eingabe → neutral', () => {
    const s1 = { x: 0.4, y: 0.5 };
    const s2 = { x: 0.6, y: 0.5 };
    expect(twoHandGesture({ x: 0.401, y: 0.5 }, { x: 0.599, y: 0.5 }, s1, s2).zoomFactor).toBe(1);
    expect(twoHandGesture({ x: NaN, y: 0 }, s2, s1, s2)).toEqual({ zoomFactor: 1, rotateRad: 0, distance: 0, angle: 0, midpoint: { x: 0.5, y: 0.5 } });
  });
});

function faceWithIris(dx: number, dy: number) {
  const lm = Array.from({ length: 478 }, () => ({ x: 0.5, y: 0.5 }));
  // linkes Auge: Winkel 0.40/0.48, Iris Mitte 0.44+dx
  lm[33] = { x: 0.4, y: 0.5 };
  lm[133] = { x: 0.48, y: 0.5 };
  lm[159] = { x: 0.44, y: 0.47 };
  lm[145] = { x: 0.44, y: 0.53 };
  lm[468] = { x: 0.44 + dx, y: 0.5 + dy };
  // rechtes Auge: Winkel 0.52/0.60, Iris Mitte 0.56+dx
  lm[362] = { x: 0.52, y: 0.5 };
  lm[263] = { x: 0.6, y: 0.5 };
  lm[386] = { x: 0.56, y: 0.47 };
  lm[374] = { x: 0.56, y: 0.53 };
  lm[473] = { x: 0.56 + dx, y: 0.5 + dy };
  return lm;
}

describe('Augensteuerung-Mathematik (Punkt 5)', () => {
  it('Iris in der Mitte → Bildschirm-Mitte; Iris nach Bild-links → Blick nach rechts (Spiegelung)', () => {
    const mid = gazePoint(faceWithIris(0, 0), GAZE_DEFAULT_CALIB)!;
    expect(mid.x).toBeCloseTo(0.5, 1);
    expect(mid.y).toBeCloseTo(0.5, 1);
    const right = gazePoint(faceWithIris(-0.015, 0), GAZE_DEFAULT_CALIB)!;
    expect(right.x).toBeGreaterThan(0.6);
    const down = gazePoint(faceWithIris(0, 0.01), GAZE_DEFAULT_CALIB)!;
    expect(down.y).toBeGreaterThan(0.55);
  });
  it('zu wenige Punkte → null', () => {
    expect(gazePoint([{ x: 0, y: 0 }])).toBeNull();
    expect(gazePoint(null)).toBeNull();
  });
  it('Verweil-Klick feuert genau einmal nach 1,2 s und erst nach Verlassen erneut', () => {
    const d = new DwellTracker(1200, 0.05);
    const p = { x: 0.5, y: 0.5 };
    expect(d.update(0, p)).toBe(false);
    expect(d.update(600, p)).toBe(false);
    expect(d.update(1200, p)).toBe(true);
    expect(d.update(2400, p)).toBe(false);
    expect(d.update(2500, { x: 0.9, y: 0.9 })).toBe(false);
    expect(d.update(3700, { x: 0.9, y: 0.9 })).toBe(true);
  });
});

describe('Diagnose-Ampeln (Punkt 7)', () => {
  it('alles gut → ok, keine Reparaturen nötig', () => {
    const r = buildDiagnoseReport({
      online: true, providerLabel: 'Gemini', providerHasKey: true, providerReachable: true,
      freeDiskBytes: 20 * 1024 ** 3, jarvisProcesses: 6, piperAvailable: true, micFound: true, cameraFound: true
    });
    expect(r.ok).toBe(true);
    expect(r.summary).toMatch(/Alles in Ordnung/);
  });
  it('Speicher unter 5 GB + Stimme kaputt → Probleme mit Reparatur-Vorschlägen', () => {
    const r = buildDiagnoseReport({
      online: true, providerLabel: 'Gemini', providerHasKey: true, providerReachable: false,
      freeDiskBytes: 2 * 1024 ** 3, jarvisProcesses: 6, piperAvailable: false, micFound: false
    });
    expect(r.ok).toBe(false);
    expect(r.items.find((i) => i.id === 'disk')?.repair).toBe('cache-clear');
    expect(r.items.find((i) => i.id === 'voice')?.repair).toBe('voice-restart');
    expect(r.items.find((i) => i.id === 'provider')?.repair).toBe('provider-retest');
    expect(r.items.find((i) => i.id === 'mic')?.status).toBe('error');
  });
});

const J = (patch: Partial<BahnJourney>): BahnJourney => ({
  id: 'x', from: 'Beispielstadt', to: 'Hannover Hbf', departure: '2026-12-09T08:30:00.000Z', arrival: '2026-12-09T09:15:00.000Z',
  delayMin: 0, transfers: 0, platform: '3', trains: ['RE 70'], ...patch
});

describe('Bahn (Punkt 9)', () => {
  const now = new Date('2026-12-08T20:00:00');
  it('Befehle parsen: von/nach, nur nach (Heimatort), Überwachen, morgen + Uhrzeit', () => {
    expect(parseBahnCommand('Zug von Beispielstadt nach Hannover morgen um 8:30', { now })).toMatchObject({ kind: 'search', from: 'Beispielstadt', to: 'Hannover' });
    const c = parseBahnCommand('Zug von Beispielstadt nach Hannover morgen um 8:30', { now })!;
    expect(new Date(c.when).getDate()).toBe(9);
    expect(parseBahnCommand('Zug nach Hannover', { home: 'Beispielstadt', now })).toMatchObject({ kind: 'search', from: 'Beispielstadt', to: 'Hannover', when: '' });
    expect(parseBahnCommand('Überwache meinen Zug nach Hannover', { home: 'Beispielstadt', now })).toMatchObject({ kind: 'watch', to: 'Hannover' });
    expect(parseBahnCommand('Überwache meinen Zug', { now })).toMatchObject({ kind: 'watch', to: '' });
    expect(parseBahnCommand('Wie ist das Wetter?', { now })).toBeNull();
  });
  it('formatJourney: deutsch mit Gleis, Umstieg, Verspätung', () => {
    const s = formatJourney(J({ delayMin: 7, transfers: 1 }), now);
    expect(s).toMatch(/Gleis 3/);
    expect(s).toMatch(/Verspätung 7 Minuten/);
    expect(s).toMatch(/1 Umstieg/);
    expect(formatJourney(J({ cancelled: true }), now)).toMatch(/fällt aus/);
  });
  it('diffJourney: Verspätung ab 5 Min, Ausfall, Gleiswechsel, sonst null', () => {
    expect(diffJourney(J({}), J({ delayMin: 3 }))).toBeNull();
    expect(diffJourney(J({}), J({ delayMin: 9 }))).toMatch(/Verspätung/);
    expect(diffJourney(J({}), J({ cancelled: true }))).toMatch(/fällt aus/);
    expect(diffJourney(J({}), J({ platform: '5' }))).toMatch(/Gleiswechsel/);
    expect(diffJourney(J({}), J({}))).toBeNull();
  });
  it('mapApiJourney bildet die DB-API-Antwort ab', () => {
    const raw = {
      legs: [
        {
          origin: { id: '8000152', name: 'Beispielstadt' }, destination: { id: '8000152', name: 'Hannover Hbf' },
          departure: '2026-12-09T08:37:00+01:00', plannedDeparture: '2026-12-09T08:30:00+01:00',
          arrival: '2026-12-09T09:15:00+01:00', plannedArrival: '2026-12-09T09:15:00+01:00',
          departurePlatform: '3', line: { name: 'RE 70' }
        }
      ]
    };
    const j = mapApiJourney(raw, 'Beispielstadt', 'Hannover')!;
    expect(j.delayMin).toBe(7);
    expect(j.platform).toBe('3');
    expect(j.trains).toEqual(['RE 70']);
    expect(j.fromId).toBe('8000152');
  });
  it('mapDbfDeparture: Direktverbindung nur, wenn Ziel nach dem Start auf der Route liegt', () => {
    const raw = {
      train: 'SBH S5', scheduledDeparture: '22:20', delayDeparture: 4, platform: '3', isCancelled: 0, destination: 'Hannover Flughafen',
      route: [{ name: 'Paderborn Hbf' }, { name: 'Beispielstadt' }, { name: 'Springe' }, { name: 'Hannover Hbf' }, { name: 'Hannover Flughafen' }]
    };
    const j = mapDbfDeparture(raw, 'Beispielstadt', 'Hannover Hbf', new Date('2026-12-08T12:00:00'))!;
    expect(j).toMatchObject({ from: 'Beispielstadt', to: 'Hannover Hbf', delayMin: 4, platform: '3', transfers: 0 });
    expect(j.arrival).toBe('');
    expect(formatJourney(j, new Date('2026-12-08T12:00:00'))).toMatch(/Ankunftszeit siehe Aushang/);
    expect(mapDbfDeparture(raw, 'Beispielstadt', 'Berlin Hbf', new Date())).toBeNull();
    expect(mapDbfDeparture(raw, 'Hannover Hbf', 'Beispielstadt', new Date())).toBeNull();
  });
});

describe('Kontakte-Import (Punkt 10)', () => {
  it('vCard parsen (FN, TEL, EMAIL, NOTE, N-Rückfall)', () => {
    const vcf = [
      'BEGIN:VCARD', 'VERSION:3.0', 'FN:Ali Beispiel', 'TEL;TYPE=CELL:+49 151 2345678', 'EMAIL:Ali@Example.de', 'NOTE:Kollege', 'END:VCARD',
      'BEGIN:VCARD', 'VERSION:3.0', 'N:Muster;Max;;;', 'TEL:05151 12345', 'END:VCARD'
    ].join('\r\n');
    const list = parseVCard(vcf);
    expect(list).toHaveLength(2);
    expect(list[0]).toMatchObject({ name: 'Ali Beispiel', phone: '+491512345678', email: 'ali@example.de', note: 'Kollege' });
    expect(list[1].name).toBe('Max Muster');
  });
  it('CSV parsen (Kopfzeile deutsch, Semikolon, Anführungszeichen)', () => {
    const csv = 'Name;Telefon;E-Mail;Notiz\n"Mama";0151 2345678;;Notfall\nAli;+49 170 1234567;ali@example.de;"Kollege, Schicht"';
    const list = parseContactsCsv(csv);
    expect(list).toHaveLength(2);
    expect(list[0]).toMatchObject({ name: 'Mama', phone: '01512345678' });
    expect(list[1].note).toBe('Kollege, Schicht');
  });
  it('Dubletten über E-Mail/Telefon erkennen', () => {
    const existing = [{ name: 'Ali', email: 'ali@example.de' }];
    const { fresh, duplicates } = dedupeContacts(
      [
        { name: 'Ali Neu', email: 'ALI@example.de' },
        { name: 'Bea', phone: '0151 9999999' },
        { name: 'Bea 2', phone: '01519999999' }
      ],
      existing
    );
    expect(fresh.map((c) => c.name)).toEqual(['Bea']);
    expect(duplicates).toHaveLength(2);
  });
});

describe('Mail-Konten-Slots (Punkt 10)', () => {
  it('hinzufügen, aktiv umschalten, entfernen (genau ein aktiver)', () => {
    let list = addMailSlot([], 'Hauptkonto');
    expect(list[0].active).toBe(true);
    list = addMailSlot(list, 'Arbeit');
    expect(list).toHaveLength(2);
    list = setActiveMailSlot(list, list[1].id);
    expect(list.filter((s) => s.active)).toHaveLength(1);
    expect(list[1].active).toBe(true);
    list = removeMailSlot(list, list[1].id);
    expect(list).toHaveLength(1);
    expect(list[0].active).toBe(true);
  });
  it('cleanMailSlots verwirft Unsinn und Tokens-Felder', () => {
    const clean = cleanMailSlots([{ id: 'slot-abc123', label: ' Privat ', email: 'A@B.de', refresh_token: 'geheim', active: true }, { label: '' }, 'x']);
    expect(clean).toHaveLength(1);
    expect(clean[0]).toMatchObject({ label: 'Privat', email: 'a@b.de', active: true });
    expect(JSON.stringify(clean)).not.toMatch(/geheim/);
  });
});

describe('Live-Sehen (Punkt 13)', () => {
  const now = new Date('2026-12-08T12:00:00');
  it('Ablaufdaten erkennen (TT.MM.JJJJ, Monatsende, abgelaufen)', () => {
    const f = findExpiryDates('MHD 12.03.2027 und 01.12.2026, Charge 03/2027', now);
    expect(f.length).toBe(3);
    expect(f.find((x) => x.raw === '01.12.2026')?.expired).toBe(true);
    expect(f.find((x) => x.raw === '12.03.2027')?.expired).toBe(false);
    expect(f.find((x) => x.raw.includes('03/2027'))?.date).toBe('2027-03-31');
  });
  it('Klassifikation: abgelaufen = wichtig mit Ansage, normaler Text = normal', () => {
    expect(classifyFinding('Milch, MHD 01.12.2026', now).level).toBe('wichtig');
    expect(classifyFinding('Milch, MHD 01.12.2026', now).alertText).toMatch(/abgelaufen/);
    expect(classifyFinding('Ein Tisch und ein Stuhl.', now).level).toBe('normal');
    expect(classifyFinding('Achtung Warnung auf dem Etikett', now).level).toBe('wichtig');
  });
  it('Anti-Nerv: kein Doppel, 60-s-Abstand, nur wichtige Funde', () => {
    const f = classifyFinding('MHD 01.12.2026', now);
    expect(shouldAnnounce(f, '', 0, 100_000)).toBe(true);
    expect(shouldAnnounce(f, f.alertText!, 0, 100_000)).toBe(false);
    expect(shouldAnnounce(f, '', 90_000, 100_000)).toBe(false);
    expect(shouldAnnounce(classifyFinding('Ein Tisch.', now), '', 0, 100_000)).toBe(false);
  });
  it('Live-Sehen-Befehle', () => {
    expect(parseLiveSeeCommand('Live-Sehen an')).toBe(true);
    expect(parseLiveSeeCommand('Jarvis, Live-Sehen aus')).toBe(false);
    expect(parseLiveSeeCommand('Was siehst du?')).toBeNull();
  });
});
