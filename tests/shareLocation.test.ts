import { describe, expect, it } from 'vitest';
import { findContact, isAllowedOpenUrl, mapsLink, parseShareLocation, shareText, waLink, waNumber } from '../src/shared/shareLocation';
import { PROJECTS } from '../src/shared/projects';

describe('0.66 Standort teilen', () => {
  it('erkennt die Befehle', () => {
    expect(parseShareLocation('Teile meinen Standort')).toEqual({ to: null });
    expect(parseShareLocation('Jarvis, schick meinen Standort an Mama.')).toEqual({ to: 'mama' });
    expect(parseShareLocation('Standort teilen')).toEqual({ to: null });
    expect(parseShareLocation('Wie ist das Wetter?')).toBeNull();
    expect(parseShareLocation('Teile meinen Standort mit mir')?.to ?? null).toBeNull();
  });
  it('baut Link und Text', () => {
    expect(mapsLink(52.520008, 13.404954)).toBe('https://www.google.com/maps?q=52.52001,13.40495');
    expect(shareText(52.52, 13.4, 34)).toContain('etwa 30 m');
    expect(shareText(52.52, 13.4, 2500)).toContain('2,5 km');
  });
  it('macht WhatsApp-Nummern', () => {
    expect(waNumber('0171 1234567')).toBe('491711234567');
    expect(waNumber('+49 171 1234567')).toBe('491711234567');
    expect(waNumber('0049 171 1234567')).toBe('491711234567');
    expect(waNumber('112')).toBeNull();
  });
  it('findet Kontakte nach Name oder Beziehung', () => {
    const c = [{ name: 'Aisha Alexa', relation: 'Mama', phone: '0171' }, { name: 'Bekzod', relation: 'Bruder' }];
    expect(findContact(c, 'mama')?.name).toBe('Aisha Alexa');
    expect(findContact(c, 'meinen Bruder')?.name).toBe('Bekzod');
    expect(findContact(c, 'aisha')?.name).toBe('Aisha Alexa');
    expect(findContact(c, 'Tante')).toBeNull();
  });
  it('öffnet nur freigegebene Adressen', () => {
    const repos = PROJECTS.map((p) => p.repo);
    expect(isAllowedOpenUrl(waLink('491711234567', 'Hier bin ich'), repos)).toBe(true);
    expect(isAllowedOpenUrl('https://github.com/openclaw/openclaw', repos)).toBe(true);
    expect(isAllowedOpenUrl('https://github.com/evil/evil', repos)).toBe(false);
    expect(isAllowedOpenUrl('http://wa.me/491711234567?text=x', repos)).toBe(false);
    expect(isAllowedOpenUrl('https://wa.me/491711234567?text=x&phone=1', repos)).toBe(false);
    expect(isAllowedOpenUrl('https://wa.me.evil.com/491711234567', repos)).toBe(false);
    expect(isAllowedOpenUrl('https://user@github.com/openclaw/openclaw', repos)).toBe(false);
    expect(isAllowedOpenUrl('kein link', repos)).toBe(false);
  });
});
