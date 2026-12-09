import { describe, expect, it } from 'vitest';
import { isTravelUrl, mapsRouteUrl, mapsSearchUrl, parseTravelCommand, TRAVEL_INFO } from '../src/shared/travel';

const now = new Date(2026, 10, 28, 20, 0);

describe('0.39: Wege und Fahrten', () => {
  it('Weg mit Verkehrsmittel', () => {
    expect(parseTravelCommand('Jarvis, wie komme ich nach Hannover?', now)).toEqual({ kind: 'route', dest: 'Hannover', origin: 'here', mode: 'transit' });
    expect(parseTravelCommand('Wie komme ich mit dem Fahrrad zum Bahnhof Beispielstadt?', now)).toMatchObject({ dest: 'Bahnhof Beispielstadt', mode: 'bicycling' });
    expect(parseTravelCommand('Wie komme ich zu Fuß nach Beispielstadt', now)).toMatchObject({ dest: 'Beispielstadt', mode: 'walking' });
    expect(parseTravelCommand('Route nach Hamburg mit dem Auto', now)).toMatchObject({ dest: 'Hamburg', mode: 'driving' });
    expect(parseTravelCommand('Wann fährt der nächste Zug nach Hamburg?', now)).toMatchObject({ dest: 'Hamburg', mode: 'transit' });
    expect(parseTravelCommand('Wie komme ich von zu Hause nach Hannover', now)).toMatchObject({ origin: 'home', dest: 'Hannover' });
    expect(parseTravelCommand('Wie komme ich von Beispielstadt nach Hannover', now)).toMatchObject({ origin: 'Beispielstadt', dest: 'Hannover' });
    expect(parseTravelCommand('Welcher Bus fährt zum Klinikum Beispielstadt', now)).toMatchObject({ dest: 'Klinikum Beispielstadt', mode: 'transit' });
  });
  it('Ort und Adresse zeigen', () => {
    expect(parseTravelCommand('Wo ist der Bahnhof Beispielstadt?', now)).toEqual({ kind: 'place', query: 'Bahnhof Beispielstadt' });
    expect(parseTravelCommand('Zeig mir die Bahnhofstraße 5 in Beispielstadt auf der Karte', now)).toEqual({ kind: 'place', query: 'Bahnhofstraße 5 in Beispielstadt' });
    expect(parseTravelCommand('Such Bahnhofstraße 5, Beispielstadt', now)).toEqual({ kind: 'place', query: 'Bahnhofstraße 5, Beispielstadt' });
    expect(parseTravelCommand('Öffne Google Maps', now)).toEqual({ kind: 'place', query: '' });
    expect(parseTravelCommand('Öffne bahn.de', now)).toEqual({ kind: 'bahn' });
  });
  it('Fahrt merken mit Erinnerung 30 Minuten vorher', () => {
    const c = parseTravelCommand('Ich fahre morgen um 8 Uhr mit der S5 nach Hannover', now);
    expect(c).toMatchObject({ kind: 'trip', dest: 'Hannover', line: 'S5', departure: '2026-11-29T08:00' });
    expect(c && c.kind === 'trip' && c.draft?.wann).toBe('2026-11-29T07:30');
    const d = parseTravelCommand('Ich nehme morgen um 17 Uhr den RE 7 nach Hamburg', now);
    expect(d).toMatchObject({ kind: 'trip', line: 'RE7', dest: 'Hamburg' });
    expect(parseTravelCommand('Ich fahre nach Hamburg', now)).toMatchObject({ kind: 'trip', dest: 'Hamburg', draft: null });
  });
  it('Heimadresse', () => {
    expect(parseTravelCommand('Meine Adresse ist Bahnhofstraße 5, Beispielstadt', now)).toEqual({ kind: 'setHome', address: 'Bahnhofstraße 5, Beispielstadt' });
  });
  it('löst nicht bei anderen Befehlen aus', () => {
    for (const s of ['Zeig mir den Desktop', 'Zeig die Einkaufsliste', 'Öffne Word', 'Wo ist meine Liste', 'Erinnere mich morgen um 9 Uhr an den Arzttermin', 'Wie spät ist es?', 'Wie komme ich auf andere Gedanken'])
      expect(parseTravelCommand(s, now), s).toBeNull();
  });
  it('nur sichere Adressen', () => {
    expect(mapsRouteUrl('Hannover', 'transit')).toBe('https://www.google.com/maps/dir/?api=1&destination=Hannover&travelmode=transit');
    expect(isTravelUrl(mapsRouteUrl('Bahnhof Beispielstadt', 'bicycling', 'Beispielstadt'))).toBe(true);
    expect(isTravelUrl(mapsSearchUrl('Rathaus Beispielstadt'))).toBe(true);
    expect(isTravelUrl('https://www.bahn.de/')).toBe(true);
    expect(isTravelUrl('https://evil.example/maps/dir/?api=1&x')).toBe(false);
    expect(isTravelUrl('http://www.google.com/maps/search/?api=1&query=x')).toBe(false);
  });
  it('Fragen zu Mitnahme und Barrierefreiheit gehen in die Websuche', () => {
    for (const s of ['Darf ich mein Fahrrad mitnehmen in der S-Bahn?', 'Ist der Bahnhof Beispielstadt barrierefrei?', 'Darf ich den E-Scooter mitnehmen?', 'Kann ich mit Rollator in den Bus?', 'Hat die S5 Verspätung?'])
      expect(TRAVEL_INFO.test(s), s).toBe(true);
  });
});

describe('0.40: Karte im Fenster per Sprache', () => {
  it('Karten-Befehle', async () => {
    const { parseMapCommand } = await import('../src/shared/travel');
    expect(parseMapCommand('Jarvis, zeig mir die Karte')).toBe('show');
    expect(parseMapCommand('Karte aus')).toBe('close');
    expect(parseMapCommand('Mach die Karte größer')).toBe('big');
    expect(parseMapCommand('Karte klein')).toBe('small');
    expect(parseMapCommand('Zeig mir die Bahnhofstraße 5 in Beispielstadt auf der Karte')).toBeNull();
    expect(parseMapCommand('Notfall')).toBeNull();
    expect(parseTravelCommand('Zeig mir die Karte', now)).toBeNull();
  });
});

describe('0.41.1: Folgesätze aus dem echten Test (28.11.)', () => {
  it('„da hin“ nimmt das letzte Ziel, „Zeig es mir“ zeigt es', () => {
    expect(parseTravelCommand('Herr Jarvis, wie komme ich jetzt da hin, zu Fuß?', now, { lastDest: 'Leipziger Straße 26, Beispielstadt' })).toEqual({ kind: 'route', dest: 'Leipziger Straße 26, Beispielstadt', origin: 'here', mode: 'walking' });
    expect(parseTravelCommand('Wie komme ich dahin?', now)).toMatchObject({ kind: 'route', dest: '' });
    expect(parseTravelCommand('Hey, Jarvis. Zeig es mir.', now, { lastDest: 'Bahnhof Beispielstadt' })).toEqual({ kind: 'place', query: 'Bahnhof Beispielstadt' });
    expect(parseTravelCommand('Zeig es mir', now)).toBeNull();
  });
  it('„von … nach …“ ohne „wie komme ich“', () => {
    expect(parseTravelCommand('Herr Jarvis, von Morgensternstraße 15 nach Leipziger Straße 26.', now)).toEqual({ kind: 'route', dest: 'Leipziger Straße 26', origin: 'Morgensternstraße 15', mode: 'transit' });
    expect(parseTravelCommand('Von hier nach Hannover zu Fuß', now)).toMatchObject({ origin: 'here', dest: 'Hannover', mode: 'walking' });
  });
});
