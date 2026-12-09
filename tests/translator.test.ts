import { describe, expect, it } from 'vitest';
import { detectLanguage, findPackage, translateText } from '../src/shared/translator';

describe('translator', () => {
  it('Sprach-Erkennung DE/EN/RU/TG', () => {
    expect(detectLanguage('Der Patient ist im Zimmer und braucht Ruhe').language).toBe('de');
    expect(detectLanguage('The patient is in the room and you can help').language).toBe('en');
    expect(detectLanguage('Пациент находится в палате и ему нужна помощь').language).toBe('ru');
    expect(detectLanguage('Ман ба кӯмак ниёз дорам').language).toBe('tg');
    expect(detectLanguage('12345 !!!').language).toBe('unbekannt');
  });
  it('Bergamot-Pakete mit Größen', () => {
    expect(findPackage('de', 'en')!.sizeMb).toBeGreaterThan(0);
    expect(findPackage('de', 'tg')).toBeNull();
  });
  it('Paket fehlt → Download-Vorschlag mit Größe, sendLocked', async () => {
    const card = await translateText('Der Patient braucht Ruhe', 'en', { installedPackages: [] });
    expect(card.status).toBe('paket-fehlt');
    expect(card.message).toContain('MB');
    expect(card.sendLocked).toBe(true);
  });
  it('Offline-Übersetzung über injizierte Bergamot-Fn → Prüfkarte', async () => {
    const card = await translateText('Der Patient braucht Ruhe', 'en', { installedPackages: ['de-en'], bergamot: async () => 'The patient needs rest' });
    expect(card.status).toBe('uebersetzt');
    expect(card.via).toBe('bergamot');
    expect(card.translated).toContain('patient');
    expect(card.message).toContain('gesendet wird nichts');
  });
  it('Tadschikisch → LLM-Weg mit ehrlichem Hinweis', async () => {
    const card = await translateText('Ich brauche Hilfe', 'tg', { llm: async () => 'Ман ба кӯмак ниёз дорам' });
    expect(card.via).toBe('llm');
    expect(card.message).toContain('LLM');
    const noLlm = await translateText('Ich brauche Hilfe', 'tg', {});
    expect(noLlm.status).toBe('nicht-moeglich');
  });
  it('Unbekannte Sprache → ehrlich kein Raten; gleiche Sprache → keine Übersetzung', async () => {
    const unk = await translateText('12345', 'en', { installedPackages: ['de-en'] });
    expect(unk.status).toBe('nicht-moeglich');
    const same = await translateText('Der Patient ist hier', 'de', {});
    expect(same.status).toBe('uebersetzt');
    expect(same.translated).toBe('Der Patient ist hier');
  });
});
