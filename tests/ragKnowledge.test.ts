import { describe, expect, it } from 'vitest';
import { EMBEDDING_DIM, answerFromKnowledge, checkQuizAnswer, chunkDocument, cosineSimilarity, e5PassageText, e5QueryText, embedChunks, makeFlashcard, makeGapQuestion, makeMcQuestion, searchKnowledge, type EmbedFn } from '../src/shared/ragKnowledge';

/** Fake-Embedding: Keyword-basiert, 384 Dim. */
const fakeEmbed: EmbedFn = async (text) => {
  const v = new Array(EMBEDDING_DIM).fill(0);
  const words = text.toLowerCase().split(/\s+/);
  for (const w of words) {
    let h = 0;
    for (const ch of w) h = (h * 31 + ch.charCodeAt(0)) % EMBEDDING_DIM;
    v[h] += 1;
  }
  return v;
};

const doc = {
  fileName: 'Pflegebuch.pdf',
  pages: [
    { page: 142, text: 'Hypoglykämie bedeutet ein zu niedriger Blutzuckerwert. Symptome sind Schwitzen, Zittern und Unruhe. Bei Verdacht sofort Blutzucker messen und Traubenzucker geben.' },
    { page: 143, text: 'Dekubitus entsteht durch Druck auf der Haut. Regelmäßiges Umlagern beugt Dekubitus vor. Die Haut muss täglich kontrolliert werden.' },
  ],
};

describe('ragKnowledge', () => {
  it('Chunking behält Seitenzahlen', () => {
    const chunks = chunkDocument(doc, { maxChars: 120 });
    expect(chunks.length).toBeGreaterThan(1);
    expect(chunks.every((c) => c.fileName === 'Pflegebuch.pdf')).toBe(true);
    expect(chunks.some((c) => c.page === 142)).toBe(true);
  });
  it('e5-Präfixe', () => {
    expect(e5QueryText('Frage')).toBe('query: Frage');
    expect(e5PassageText('Text')).toBe('passage: Text');
  });
  it('Cosinus: identisch 1, orthogonal 0', () => {
    expect(cosineSimilarity([1, 0], [1, 0])).toBeCloseTo(1);
    expect(cosineSimilarity([1, 0], [0, 1])).toBe(0);
  });
  it('Suche findet Hypoglykämie-Stelle mit Quelle', async () => {
    const stored = await embedChunks(chunkDocument(doc), fakeEmbed);
    const hits = await searchKnowledge('Hypoglykämie Blutzucker Symptome', stored, fakeEmbed, { minScore: 0.1 });
    expect(hits.length).toBeGreaterThan(0);
    expect(hits[0]!.chunk.page).toBe(142);
    const ans = await answerFromKnowledge('Was ist Hypoglykämie?', hits);
    expect(ans.found).toBe(true);
    if (ans.found) expect(ans.sources[0]!.label).toContain('S. 142');
  });
  it('Keine Treffer → ehrlich „nicht in deinen Unterlagen“', async () => {
    const ans = await answerFromKnowledge('Quantenphysik?', []);
    expect(ans.found).toBe(false);
    expect(ans.answer).toContain('nicht in deinen Unterlagen');
  });
  it('LLM-Antwort ohne Quelle wird verworfen (No-Source-Satz)', async () => {
    const stored = await embedChunks(chunkDocument(doc), fakeEmbed);
    const hits = await searchKnowledge('Dekubitus', stored, fakeEmbed, { minScore: 0.05 });
    const ans = await answerFromKnowledge('Dekubitus?', hits, async () => 'Das steht nicht in deinen Unterlagen – ich finde dazu keine Stelle mit ausreichender Übereinstimmung. Ich rate nicht. Lade das passende Dokument hoch oder formuliere die Frage anders.');
    expect(ans.found).toBe(false);
  });
  it('Lückentext + Antwortprüfung', () => {
    const chunk = chunkDocument(doc)[0]!;
    const q = makeGapQuestion(chunk);
    expect(q).not.toBeNull();
    expect(q!.question).toContain('_____');
    expect(checkQuizAnswer(q!, q!.answer!).correct).toBe(true);
    expect(checkQuizAnswer(q!, 'falsch').correct).toBe(false);
  });
  it('MC-Generator validiert LLM-JSON streng', async () => {
    const chunk = chunkDocument(doc)[0]!;
    const good = await makeMcQuestion(chunk, async () => '{"frage":"Was bedeutet Hypoglykämie?","optionen":["niedriger Blutzucker","hoher Blutdruck","Fieber","Husten"],"richtig":0}');
    expect(good?.correctIndex).toBe(0);
    const bad = await makeMcQuestion(chunk, async () => 'kein json');
    expect(bad).toBeNull();
    const badIndex = await makeMcQuestion(chunk, async () => '{"frage":"x?","optionen":["a","b","c","d"],"richtig":7}');
    expect(badIndex).toBeNull();
  });
  it('Lernkarte mit Quelle', () => {
    const card = makeFlashcard(chunkDocument(doc)[0]!);
    expect(card.source.label).toContain('Pflegebuch.pdf');
    expect(card.back.length).toBeGreaterThan(10);
  });
  it('Falsche Embedding-Dimension → ehrlicher Fehler', async () => {
    await expect(embedChunks(chunkDocument(doc), async () => [1, 2, 3])).rejects.toThrow('Dimensionen');
  });
});
