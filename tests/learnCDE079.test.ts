import { describe, expect, it } from 'vitest';
import { isValidPzn, lookInstruction, LOOK_QUESTION, parseLookCommand, splitMed } from '../src/shared/lookAround';
import { isLearnLinkUrl, LEARN_LINKS, linksFor } from '../src/shared/learnLinks';
import { isAllowedOpenUrl } from '../src/shared/shareLocation';
import { approvalLabel, approvedCount, cleanApprovals, FIRST_AID_CARDS, FIRST_AID_DRAFT, isFirstAidCommand } from '../src/shared/firstAid';
import { hasDosing } from '../src/shared/learn';

describe('0.79 C – Packung per Kamera', () => {
  it('Befehle öffnen den Packungs-Modus', () => {
    for (const s of ['Scanne die Packung', 'Jarvis, welches Medikament ist das?', 'Was für ein Medikament ist das?', 'Erkenne die Medikamentenpackung', 'Packung scannen', 'lies die Tablettenpackung'])
      expect(parseLookCommand(s), s).toBe('med');
    expect(parseLookCommand('Was siehst du?')).toBe('describe');
    expect(parseLookCommand('Beipackzettel Ibuprofen')).toBeNull();
    expect(LOOK_QUESTION.med).toBe('Welches Medikament ist das?');
    expect(lookInstruction('med')).toMatch(/^\n\nDas Foto zeigt eine Arzneimittel-Packung.*KEINE Dosierung.*PZN: <8 Ziffern>/s);
  });
  it('PZN-Prüfziffer', () => {
    expect(isValidPzn('01234562')).toBe(true); // 0*1+1*2+2*3+3*4+4*5+5*6+6*7 = 112 → 112 % 11 = 2
    expect(isValidPzn('01234563')).toBe(false);
    expect(isValidPzn('1234567')).toBe(false);
    expect(isValidPzn('12345678')).toBe(true);
  });
  it('nur Name, Wirkstoff, PZN – Dosierungen fliegen raus', () => {
    const m = splitMed('Ich sehe eine Packung.\n**NAME:** Ibu-ratiopharm 400 mg Filmtabletten\nWIRKSTOFF: Ibuprofen\nPZN: 0123456-2\nNimm 3x täglich eine.');
    expect(m).toEqual({ name: 'Ibu-ratiopharm', agent: 'Ibuprofen', pzn: '01234562' });
    expect(splitMed('NAME: unbekannt\nWIRKSTOFF: unbekannt\nPZN: 12345679')).toEqual({ name: null, agent: null, pzn: null });
    expect(splitMed('Pantozol 20 mg\nirgendwas')).toEqual({ name: null, agent: null, pzn: null });
  });
});

describe('0.79 D – geprüfte Lernseiten', () => {
  it('passende Links pro Thema, nur https und offizielle Stellen', () => {
    expect(linksFor('Asthma bronchiale').map((l) => l.url)).toEqual(['https://gesund.bund.de/asthma', 'https://www.gesundheitsinformation.de/asthma.html']);
    expect(linksFor('COPD')).toHaveLength(1);
    expect(linksFor('Erste Hilfe').length).toBeGreaterThanOrEqual(3);
    expect(linksFor('Dekubitusprophylaxe')[0].url).toBe('https://gesund.bund.de/druckgeschwuer-dekubitus');
    expect(linksFor('')).toEqual([]);
    expect(linksFor('Kommunikation')).toEqual([]);
    for (const l of LEARN_LINKS) expect(new URL(l.url).protocol).toBe('https:');
  });
  it('nur genau diese Adressen dürfen geöffnet werden', () => {
    expect(isAllowedOpenUrl('https://gesund.bund.de/asthma', [])).toBe(true);
    expect(isLearnLinkUrl('https://gesund.bund.de/asthma?x=1')).toBe(false);
    expect(isAllowedOpenUrl('https://gesund.bund.de/irgendwas', [])).toBe(false);
    expect(isAllowedOpenUrl('http://gesund.bund.de/asthma', [])).toBe(false);
  });
});

describe('0.79 E – Erste-Hilfe-Karten als Entwurf', () => {
  it('Karten: eindeutige ids, keine Dosierungen, 112 kommt vor', () => {
    const ids = FIRST_AID_CARDS.map((c) => c.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const c of FIRST_AID_CARDS) {
      expect(c.id).toMatch(/-v\d+$/);
      expect(hasDosing(c.back), c.id).toBe(false);
    }
    expect(FIRST_AID_CARDS.filter((c) => c.back.includes('112')).length).toBeGreaterThanOrEqual(6);
    expect(FIRST_AID_DRAFT).toMatch(/^ENTWURF/);
  });
  it('Freigaben: nur bekannte Karten, Name und Datum nötig', () => {
    const ap = cleanApprovals({ 'notruf-v1': { by: ' Frau K. ', day: '2026-12-05' }, 'gibtsnicht-v1': { by: 'X Y', day: '2026-12-05' }, 'aed-v1': { by: 'A', day: '2026-12-05' }, 'blutung-v1': { by: 'Herr M.', day: '5.12.' } });
    expect(ap).toEqual({ 'notruf-v1': { by: 'Frau K.', day: '2026-12-05' } });
    expect(approvedCount(ap)).toBe(1);
    expect(approvalLabel(ap['notruf-v1'])).toBe('Geprüft mit Frau K. am 05.12.2026');
    expect(approvalLabel(undefined)).toBe('ENTWURF');
    expect(cleanApprovals(null)).toEqual({});
    expect(cleanApprovals([1])).toEqual({});
  });
  it('Befehle', () => {
    for (const s of ['Erste-Hilfe-Karten', 'Zeig mir die Erste Hilfe Karten', 'Jarvis, Erste Hilfe üben']) expect(isFirstAidCommand(s), s).toBe(true);
    expect(isFirstAidCommand('Wiederbelebung')).toBe(false);
    expect(isFirstAidCommand('Was ist Erste Hilfe?')).toBe(false);
  });
});
