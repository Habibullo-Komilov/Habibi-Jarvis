import { describe, expect, it } from 'vitest';
import { parseGlobeCommand } from '../src/shared/globeCommands';

describe('0.47: Globus per Sprache', () => {
  it('drehen und zoomen', () => {
    expect(parseGlobeCommand('Jarvis, dreh den Globus nach links')).toEqual({ rotate: -Math.PI / 4 });
    expect(parseGlobeCommand('Dreh die Erde ganz nach rechts')?.rotate).toBeCloseTo(Math.PI / 2);
    expect(parseGlobeCommand('Globus größer')).toEqual({ zoom: 1.35 });
    expect(parseGlobeCommand('Zoom rein')).toEqual({ zoom: 1.35 });
    expect(parseGlobeCommand('Mach den Kern kleiner')?.zoom).toBeLessThan(1);
  });
  it('löst nicht bei anderen Sätzen aus', () => {
    for (const s of ['Zeig den Globus', 'Wie spät ist es?', 'Mach die Karte größer', 'Dreh die Musik lauter']) expect(parseGlobeCommand(s), s).toBeNull();
  });
});
