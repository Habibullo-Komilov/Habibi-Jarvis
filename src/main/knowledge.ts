// 0.99: Wissensbasis-Dateien – alles bleibt im Ordner Dokumente\Jarvis-Wissen (Index als JSON, atomar geschrieben).
// PDF-Text je Seite über unpdf; .txt/.md direkt. Start-Wissen aus den 36 Pflege-Karten, wenn der Index leer ist.
import fs from 'node:fs';
import path from 'node:path';
import { chunkText, searchKnowledge, type KnowledgeCard, type KnowledgeChunk, type KnowledgeHit, type KnowledgeSource } from '../shared/knowledge';
import { readJsonFile, writeFileAtomic, writeJsonAtomic } from './safeWrite';
import { PFLEGE_BASIS_NAME, PFLEGE_BASIS_TEXT } from './knowledgeSeed';

interface KnowledgeIndex {
  version: 1;
  sources: KnowledgeSource[];
  chunks: KnowledgeChunk[];
}

const indexFile = (dir: string) => path.join(dir, 'index.json');

function save(dir: string, idx: KnowledgeIndex) {
  fs.mkdirSync(dir, { recursive: true });
  writeJsonAtomic(indexFile(dir), idx);
}

/** Index laden; leer → Start-Wissen (pflege-basis.txt aus den 36 Karten) anlegen */
export function loadIndex(dir: string): KnowledgeIndex {
  fs.mkdirSync(dir, { recursive: true });
  let idx: KnowledgeIndex | null = null;
  try {
    if (fs.existsSync(indexFile(dir))) {
      const raw = readJsonFile<KnowledgeIndex>(indexFile(dir));
      if (raw && Array.isArray(raw.chunks) && Array.isArray(raw.sources)) idx = { version: 1, sources: raw.sources, chunks: raw.chunks };
    }
  } catch {
    idx = null;
  }
  if (!idx || !idx.chunks.length) {
    const file = path.join(dir, PFLEGE_BASIS_NAME);
    if (!fs.existsSync(file)) writeFileAtomic(file, PFLEGE_BASIS_TEXT);
    const chunks = chunkText(PFLEGE_BASIS_TEXT, PFLEGE_BASIS_NAME);
    idx = { version: 1, sources: [{ name: PFLEGE_BASIS_NAME, chunks: chunks.length, importedAt: new Date().toISOString() }], chunks };
    save(dir, idx);
  }
  return idx;
}

export function listSources(dir: string): KnowledgeSource[] {
  return loadIndex(dir).sources;
}

export function removeSource(dir: string, name: string): KnowledgeSource[] {
  const idx = loadIndex(dir);
  const clean = path.basename(name);
  idx.sources = idx.sources.filter((s) => s.name !== clean);
  idx.chunks = idx.chunks.filter((c) => c.source !== clean);
  save(dir, idx);
  return idx.sources;
}

export function search(dir: string, query: string, limit = 5): KnowledgeHit[] {
  return searchKnowledge(loadIndex(dir).chunks, query, limit);
}

export function allChunks(dir: string): KnowledgeChunk[] {
  return loadIndex(dir).chunks;
}

/** PDF → Text je Seite (unpdf; läuft in Node/Electron ohne Zusatzprogramme) */
export async function pdfPages(file: string): Promise<string[]> {
  const { extractText, getDocumentProxy } = await import('unpdf');
  const data = new Uint8Array(fs.readFileSync(file));
  const pdf = await getDocumentProxy(data);
  const { text } = await extractText(pdf, { mergePages: false });
  return Array.isArray(text) ? text : [String(text ?? '')];
}

/** Datei einlesen und in den Index aufnehmen (gleicher Name wird ersetzt). Nur PDF/TXT/MD. */
export async function importFile(dir: string, file: string): Promise<KnowledgeSource> {
  const name = path.basename(file);
  const ext = path.extname(name).toLowerCase();
  let chunks: KnowledgeChunk[] = [];
  if (ext === '.pdf') {
    const pages = await pdfPages(file);
    pages.forEach((t, i) => chunks.push(...chunkText(t, name, i + 1)));
  } else if (ext === '.txt' || ext === '.md') {
    chunks = chunkText(fs.readFileSync(file, 'utf8'), name);
  } else {
    throw new Error(`„${name}“ kann ich nicht einlesen – nur PDF, TXT oder MD.`);
  }
  if (!chunks.length) throw new Error(`In „${name}“ habe ich keinen lesbaren Text gefunden.`);
  const idx = loadIndex(dir);
  idx.chunks = [...idx.chunks.filter((c) => c.source !== name), ...chunks];
  const src: KnowledgeSource = { name, chunks: chunks.length, importedAt: new Date().toISOString() };
  idx.sources = [...idx.sources.filter((s) => s.name !== name), src];
  save(dir, idx);
  return src;
}

/** Lernkarten als JSON ablegen (Jarvis-Wissen\lernkarten.json) */
export function saveCards(dir: string, cards: KnowledgeCard[]): string {
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, 'lernkarten.json');
  writeJsonAtomic(file, cards);
  return file;
}
