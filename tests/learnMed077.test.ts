import { describe, expect, it } from 'vitest';
import { articlesFor, groundedUserText, groundingText, LEARN_HINT, MED_TOPICS, sourceLine } from '../src/shared/learnSources';
import { BFARM_URL, medReply, parseMedCommand, withoutDosing } from '../src/shared/medInfo';
import { isAllowedOpenUrl } from '../src/shared/shareLocation';
import { PFK_TOPICS } from '../src/shared/learn';

describe('0.77 A – Lernwissen mit Quelle', () => {
  it('Themen und Artikel', () => {
    for (const t of MED_TOPICS) expect(PFK_TOPICS).toContain(t);
    expect(articlesFor('Applikationsarten')).toContain('Intramuskuläre Injektion');
    expect(articlesFor('asthma')).toEqual(['Asthma bronchiale']);
    expect(articlesFor('Dekubitus')).toEqual(['Dekubitus']);
    expect(articlesFor('  ')).toEqual([]);
    expect(LEARN_HINT).toBe('Lernwissen. Im Dienst gilt die ärztliche Anordnung und euer Standard.');
  });
  it('Grundlage: ohne Dosierungen, ohne Geschichte, begrenzt, mit Quelle', () => {
    const hits = [
      { title: 'Asthma bronchiale', sections: [{ heading: '', text: 'Asthma ist eine chronische Entzündung der Atemwege.' }, { heading: 'Geschichte', text: 'Schon Hippokrates …' }, { heading: 'Therapie', text: 'Inhalative Kortikoide sind Basis.\nTagesdosis 400 µg Budesonid.' }] },
      { title: 'Nebenwirkung', sections: [{ heading: '', text: 'x'.repeat(5000) }] }
    ];
    const g = groundingText(hits, 1000);
    expect(g).toContain('### Asthma bronchiale');
    expect(g).toContain('Inhalative Kortikoide');
    expect(g).not.toMatch(/400 µg|Hippokrates/);
    expect(g.length).toBeLessThan(1100);
    expect(groundedUserText('Asthma', 'TEXT')).toMatch(/^Thema: Asthma\n\nGrundlage .*keine Dosierungen nennen\):\nTEXT\n\nWICHTIG: Halte dich genau an das verlangte Antwortformat/s);
    expect(sourceLine('Wikipedia Medizin (Okt. 2026)', ['A', 'B', 'A'])).toBe('Quelle: Wikipedia Medizin (Okt. 2026) – A, B');
  });
});

describe('0.77 B – Medikament nachschlagen', () => {
  it('Befehle', () => {
    expect(parseMedCommand('Beipackzettel Ibuprofen')).toEqual({ name: 'Ibuprofen' });
    expect(parseMedCommand('Jarvis, zeig mir den Beipackzettel von Pantoprazol')).toEqual({ name: 'Pantoprazol' });
    expect(parseMedCommand('Packungsbeilage zu Metamizol?')).toEqual({ name: 'Metamizol' });
    expect(parseMedCommand('Was ist das Medikament Ramipril?')).toEqual({ name: 'Ramipril' });
    expect(parseMedCommand('Medikament Bisoprolol nachschlagen')).toEqual({ name: 'Bisoprolol' });
    expect(parseMedCommand('Infos zum Medikament Ibuprofen')).toEqual({ name: 'Ibuprofen' });
    expect(parseMedCommand('Wie spät ist es?')).toBeNull();
    expect(parseMedCommand('Medikamentenmanagement')).toBeNull();
  });
  it('Lexikon ohne Dosierungen', () => {
    const hit = {
      title: 'Ibuprofen',
      summary: 'Ibuprofen ist ein NSAR.',
      spoken: 'Ibuprofen ist ein NSAR.',
      sections: [
        { heading: '', text: 'Ibuprofen ist ein NSAR.\nÜblich sind 400 mg Tabletten.' },
        { heading: 'Dosierung', text: 'Erwachsene bis 1200 mg.' },
        { heading: 'Nebenwirkungen', text: 'Magenbeschwerden.' }
      ]
    };
    const c = withoutDosing(hit);
    expect(JSON.stringify(c)).not.toMatch(/mg|Dosierung/);
    expect(c.sections.map((s) => s.heading)).toEqual(['', 'Nebenwirkungen']);
    expect(withoutDosing({ ...hit, summary: 'Täglich 3 Tabletten.', spoken: 'Täglich 3 Tabletten.' }).spoken).toBe('');
  });
  it('nur genau die BfArM-Seite darf geöffnet werden', () => {
    expect(isAllowedOpenUrl(BFARM_URL, [])).toBe(true);
    expect(isAllowedOpenUrl(BFARM_URL + '?x=1', [])).toBe(false);
    expect(isAllowedOpenUrl('https://www.pharmnet-bund.de/andere/seite', [])).toBe(false);
    expect(isAllowedOpenUrl('http://www.pharmnet-bund.de/PharmNet/DE/Oeffentlichkeit/Arzneimittel-Informationssystem/_node.html', [])).toBe(false);
  });
  it('Antwort nennt Dosierung nur als „nach ärztlicher Anordnung“', () => {
    expect(medReply('Ibuprofen', true, 'Ibuprofen ist ein NSAR.')).toMatch(/^Ibuprofen ist ein NSAR\. Den Lexikon-Artikel ohne Dosierungen .* nur nach ärztlicher Anordnung\.$/);
    expect(medReply('Xyz', false, '')).toMatch(/^Zu Xyz habe ich im Offline-Lexikon nichts gefunden/);
  });
});

import { parseCards } from '../src/shared/learn';
describe('0.77 Karteikarten ohne VORNE/HINTEN (echte Antworten der Offline-KI)', () => {
  it('Frage-Antwort-Stil wird verstanden', () => {
    const ai =
      'Karteikarte 1 Was ist Asthma bronchiale? Es handelt sich um eine chronische Entzündung der Atemwege mit vorübergehender Verengung.\n' +
      'Karteikarte 2 Welche Auslöser gibt es? Allergene, Infekte und kalte Luft.\n' +
      'Karteikarte 3 Was ist ein Status asthmaticus? Ein schwerer, lang anhaltender Anfall – ein Notfall.\n';
    const c = parseCards(ai);
    expect(c).toHaveLength(3);
    expect(c[0]).toEqual({ front: 'Was ist Asthma bronchiale?', back: 'Es handelt sich um eine chronische Entzündung der Atemwege mit vorübergehender Verengung.' });
    expect(c[2].front).toBe('Was ist ein Status asthmaticus?');
  });
  it('richtiges Format bleibt unverändert', () => {
    expect(parseCards('VORNE: A?\nHINTEN: a.\nVORNE: B?\nHINTEN: b.\nVORNE: C?\nHINTEN: c.')).toEqual([
      { front: 'A?', back: 'a.' },
      { front: 'B?', back: 'b.' },
      { front: 'C?', back: 'c.' }
    ]);
  });
});
