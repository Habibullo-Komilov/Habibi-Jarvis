import { describe, expect, it } from 'vitest';
import { cleanGeoQuery, distanceM, distanceText, nominatimUrl, nominatimWait, osmUserAgent, parseNominatim } from '../src/shared/geo';

describe('0.40: Karte – Ortssuche und Entfernung', () => {
  it('Nominatim-Antwort lesen', () => {
    expect(parseNominatim([{ lat: '52.1036', lon: '9.3561', name: 'Beispielstadt', display_name: 'Beispielstadt, Landkreis Beispielstadt-Pyrmont, Niedersachsen' }])).toEqual({ lat: 52.1036, lon: 9.3561, name: 'Beispielstadt' });
    expect(parseNominatim([{ lat: '52.37', lon: '9.73', display_name: 'Hannover Hbf, Ernst-August-Platz, Hannover' }])?.name).toBe('Hannover Hbf, Ernst-August-Platz');
    expect(parseNominatim([])).toBeNull();
    expect(parseNominatim([{ lat: 'x', lon: '9' }])).toBeNull();
    expect(parseNominatim({ error: 'x' })).toBeNull();
  });
  it('sichere Anfrage', () => {
    expect(cleanGeoQuery('  Bahnhof\nBeispielstadt  ')).toBe('Bahnhof Beispielstadt');
    expect(nominatimUrl('Bahnhof Beispielstadt')).toBe('https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&accept-language=de&q=Bahnhof%20Beispielstadt');
    expect(osmUserAgent('0.40.0')).toMatch(/^HabibiJarvis\/0\.40\.0 /);
  });
  it('höchstens eine Anfrage pro Sekunde', () => {
    expect(nominatimWait(1000, 1500)).toBe(600);
    expect(nominatimWait(1000, 5000)).toBe(0);
  });
  it('Entfernung', () => {
    const d = distanceM({ lat: 52.1036, lon: 9.3561 }, { lat: 52.3759, lon: 9.732 });
    expect(d).toBeGreaterThan(38_000);
    expect(d).toBeLessThan(40_000);
    expect(distanceText(350)).toBe('350 m');
    expect(distanceText(1234)).toBe('1,2 km');
    expect(distanceText(38_700)).toBe('39 km');
  });
});
