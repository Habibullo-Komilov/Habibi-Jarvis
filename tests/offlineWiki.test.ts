import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { definitionTerm, htmlToSections, leadParagraph, parseWikiCommand, pickTitle, sentences, sourceLabel, spokenSummary, titleKey, wikiForPrompt } from '../src/shared/offlineWiki';
import { ZimReader } from '../src/main/zimReader';
import { createWiki } from '../src/main/engines/wikiIpc';

describe('0.72 Offline-Lexikon – Befehle', () => {
  it('erkennt Nachschlage-Befehle', () => {
    expect(parseWikiCommand('Schlag Dekubitus nach')).toEqual({ term: 'Dekubitus' });
    expect(parseWikiCommand('Jarvis, schlag mal bitte den Dekubitus nach.')).toEqual({ term: 'Dekubitus' });
    expect(parseWikiCommand('Schlag nach: Anamnese')).toEqual({ term: 'Anamnese' });
    expect(parseWikiCommand('schlage nach bei Herzinsuffizienz')).toEqual({ term: 'Herzinsuffizienz' });
    expect(parseWikiCommand('Lexikon Diabetes mellitus')).toEqual({ term: 'Diabetes mellitus' });
    expect(parseWikiCommand('Was steht im Lexikon über Pneumonie?')).toEqual({ term: 'Pneumonie' });
    expect(parseWikiCommand('Such im Lexikon nach Thrombose')).toEqual({ term: 'Thrombose' });
    expect(parseWikiCommand('Offline-Lexikon')).toEqual({ term: '' });
    expect(parseWikiCommand('Öffne das Lexikon')).toEqual({ term: '' });
  });
  it('lässt normale Sätze in Ruhe', () => {
    expect(parseWikiCommand('Wie wird das Wetter?')).toBeNull();
    expect(parseWikiCommand('Schlag mir was vor')).toBeNull();
    expect(parseWikiCommand('Was ist Dekubitus?')).toBeNull();
  });
  it('Begriff aus „Was ist …?“ (nur Offline-Hintergrund)', () => {
    expect(definitionTerm('Was ist ein Dekubitus?')).toBe('Dekubitus');
    expect(definitionTerm('Jarvis, was bedeutet Anamnese')).toBe('Anamnese');
    expect(definitionTerm('Was versteht man unter Pflegeprozess?')).toBe('Pflegeprozess');
    expect(definitionTerm('Erklär mir mal Hypertonie')).toBe('Hypertonie');
    expect(definitionTerm('Was ist heute los?')).toBeNull();
    expect(definitionTerm('Was ist das?')).toBeNull();
    expect(definitionTerm('Was ist der Unterschied zwischen Typ eins und Typ zwei bei Diabetes')).toBeNull();
  });
});

describe('0.72 Offline-Lexikon – Titel finden', () => {
  const titles = ['Anamnese', 'Dekubitus', 'Dekubitusprophylaxe', 'Diabetes mellitus', 'Diabetes mellitus Typ 2', 'Straße', 'Pneumonie'];
  const keys = titles.map(titleKey);
  const find = (q: string) => {
    const p = pickTitle(keys, q);
    return p ? titles[p.index] : null;
  };
  it('genau, groß/klein, ß, Mehrzahl, Anfang, Wort', () => {
    expect(find('dekubitus')).toBe('Dekubitus');
    expect(find('strasse')).toBe('Straße');
    expect(find('Pneumonien')).toBe('Pneumonie');
    expect(find('Dekubitusprophy')).toBe('Dekubitusprophylaxe');
    expect(find('mellitus')).toBe('Diabetes mellitus');
    expect(find('Xylophon')).toBeNull();
    expect(pickTitle(keys, 'Diabetes mellitus')!.suggestions.map((i) => titles[i])).toEqual(['Diabetes mellitus Typ 2']);
  });
});

const SAMPLE = `<html><head><style>.x{}</style><script>alert(1)</script></head><body>
<h1>Dekubitus</h1>
<table class="infobox"><tr><td>ICD-10 <table><tr><td>L89</td></tr></table></td></tr></table>
<p>Ein <b>Dekubitus</b> (lat. <i>decumbere</i> ‚sich niederlegen‘) ist eine lokal begrenzte Schädigung der Haut, z. B. am Steißbein.<sup class="reference">[1]</sup> Er entsteht durch Druck &amp; Scherkräfte. Ein dritter Satz folgt hier.</p>
<h2>Prophylaxe<span>[Bearbeiten]</span></h2>
<ul><li>Lagerung alle 2 Stunden</li><li>Hautinspektion</li></ul>
<p>{{{07-BEZEICHNUNG}}}</p>
<h2>Einzelnachweise</h2><p>Quelle 1</p>
</body></html>`;

describe('0.72 Offline-Lexikon – Text aufbereiten', () => {
  const secs = htmlToSections(SAMPLE, 'Dekubitus');
  it('Abschnitte ohne Tabellen, Fußnoten, Skripte, Vorlagenreste', () => {
    const all = JSON.stringify(secs);
    expect(all).not.toMatch(/L89|alert|\[1\]|BEZEICHNUNG|Quelle 1|Bearbeiten/);
    expect(secs.map((s) => s.heading)).toEqual(['', 'Prophylaxe']);
    expect(secs[1].text).toBe('• Lagerung alle 2 Stunden\n• Hautinspektion');
    expect(secs[0].text).toContain('Druck & Scherkräfte');
  });
  it('Kurzfassung zum Vorlesen: zwei Sätze, ohne Klammern, „z. B.“ bleibt ganz', () => {
    const lead = leadParagraph(secs);
    const spoken = spokenSummary(lead);
    expect(spoken).toBe('Ein Dekubitus ist eine lokal begrenzte Schädigung der Haut, z. B. am Steißbein. Er entsteht durch Druck & Scherkräfte.');
    expect(spokenSummary('A'.repeat(130) + '. Zweiter Satz.')).toBe('A'.repeat(130) + '.');
    expect(sentences('Das ist z. B. gut. Und ca. 5 mg. Ende!')).toEqual(['Das ist z. B. gut.', 'Und ca. 5 mg.', 'Ende!']);
  });
  it('Hintergrund für die Offline-KI ist begrenzt und gekennzeichnet', () => {
    const p = wikiForPrompt({ title: 'Dekubitus', source: 'Wikipedia Medizin (Okt. 2026)', sections: [{ heading: '', text: 'x'.repeat(5000) }], summary: '', spoken: '', suggestions: [] }, 800);
    expect(p).toMatch(/^Aus dem Offline-Lexikon \(Wikipedia Medizin \(Okt\. 2026\)\), Artikel „Dekubitus“/);
    expect(p).toMatch(/Dosierungen nie als Anweisung/);
    expect(p.length).toBeLessThan(1000);
  });
  it('Paketname', () => {
    expect(sourceLabel('C:\\x\\wikipedia_de_medicine_nopic_2026-10.zim')).toBe('Wikipedia Medizin (Okt. 2026)');
    expect(sourceLabel('wikipedia_de_top_mini_2026-03.zim')).toBe('Wikipedia Top-Artikel (März 2026)');
    expect(sourceLabel('irgendwas.zim')).toBe('irgendwas');
  });
});

// ---------- kleine echte ZIM-Datei bauen (Format wie Kiwix) ----------
function cluster(blobs: string[], zstd: boolean): Buffer {
  const data = blobs.map((b) => Buffer.from(b, 'utf8'));
  const offs = Buffer.alloc(4 * (data.length + 1));
  let o = offs.length;
  data.forEach((d, i) => {
    offs.writeUInt32LE(o, 4 * i);
    o += d.length;
  });
  offs.writeUInt32LE(o, 4 * data.length);
  const body = Buffer.concat([offs, ...data]);
  return Buffer.concat([Buffer.from([zstd ? 5 : 1]), zstd ? zlib.zstdCompressSync(body) : body]);
}

function buildZim(file: string) {
  const mimes = Buffer.from('text/html\0text/css\0\0', 'utf8');
  type E = { url: string; title?: string; mime?: number; c?: number; b?: number; redirect?: number };
  const entries: E[] = [
    { url: 'Anamnese', mime: 0, c: 0, b: 0 },
    { url: 'Dekubitus', mime: 0, c: 0, b: 1 },
    { url: 'Dekubitusprophylaxe', mime: 0, c: 1, b: 0 },
    { url: 'Druckgeschwür', redirect: 1 },
    { url: 'Lagerung', mime: 0, c: 1, b: 2 },
    { url: 'style.css', mime: 1, c: 1, b: 1 }
  ];
  const dirents = entries.map((e) => {
    const names = Buffer.from(`${e.url}\0${e.title ?? ''}\0`, 'utf8');
    if (e.redirect !== undefined) {
      const h = Buffer.alloc(12);
      h.writeUInt16LE(0xffff, 0);
      h[3] = 'C'.charCodeAt(0);
      h.writeUInt32LE(e.redirect, 8);
      return Buffer.concat([h, names]);
    }
    const h = Buffer.alloc(16);
    h.writeUInt16LE(e.mime!, 0);
    h[3] = 'C'.charCodeAt(0);
    h.writeUInt32LE(e.c!, 8);
    h.writeUInt32LE(e.b!, 12);
    return Buffer.concat([h, names]);
  });
  const clusters = [
    cluster(['<p>Die Anamnese ist die Erhebung der Vorgeschichte eines Patienten durch Befragung.</p>', SAMPLE], true),
    cluster(['<h2>Maßnahmen</h2><p>Die Dekubitusprophylaxe umfasst alle Maßnahmen, die einen Dekubitus verhindern sollen.</p>', 'body{}', `<html><head><meta http-equiv="refresh" content="0;URL='./Dekubitus#Prophylaxe'" /></head><body></body></html>`], false)
  ];
  const n = entries.length;
  const mimePos = 80;
  const urlPtrPos = mimePos + mimes.length;
  const titlePtrPos = urlPtrPos + 8 * n;
  let pos = titlePtrPos + 4 * n;
  const direntPos = dirents.map((d) => ((pos += d.length), pos - d.length));
  const clusterPtrPos = pos;
  pos += 8 * clusters.length;
  const clusterPos = clusters.map((c) => ((pos += c.length), pos - c.length));
  const checksumPos = pos;
  const head = Buffer.alloc(80);
  head.writeUInt32LE(0x044d495a, 0);
  head.writeUInt16LE(6, 4);
  head.writeUInt16LE(1, 6);
  head.writeUInt32LE(n, 24);
  head.writeUInt32LE(clusters.length, 28);
  head.writeBigUInt64LE(BigInt(urlPtrPos), 32);
  head.writeBigUInt64LE(BigInt(titlePtrPos), 40);
  head.writeBigUInt64LE(BigInt(clusterPtrPos), 48);
  head.writeBigUInt64LE(BigInt(mimePos), 56);
  head.writeUInt32LE(0xffffffff, 64);
  head.writeUInt32LE(0xffffffff, 68);
  head.writeBigUInt64LE(BigInt(checksumPos), 72);
  const u64 = (xs: number[]) => {
    const b = Buffer.alloc(8 * xs.length);
    xs.forEach((x, i) => b.writeBigUInt64LE(BigInt(x), 8 * i));
    return b;
  };
  const titles = Buffer.alloc(4 * n);
  for (let i = 0; i < n; i++) titles.writeUInt32LE(i, 4 * i);
  fs.writeFileSync(file, Buffer.concat([head, mimes, u64(direntPos), titles, ...dirents, u64(clusterPos), ...clusters, Buffer.alloc(16)]));
}

describe('0.72 Offline-Lexikon – ZIM-Leser', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kiwix-'));
  const file = path.join(dir, 'wikipedia_de_medicine_nopic_2026-10.zim');
  buildZim(file);

  it('liest Artikel (zstd + unkomprimiert), folgt Weiterleitungen, ignoriert CSS', () => {
    const r = new ZimReader(file);
    expect(r.articleCount()).toBe(5);
    expect(r.lookup('anamnese')!.html).toContain('Vorgeschichte');
    const red = r.lookup('Druckgeschwür')!;
    expect(red.title).toBe('Dekubitus');
    expect(red.html).toContain('Steißbein');
    expect(r.lookup('Dekubitusprophylaxe')!.html).toContain('verhindern');
    expect(r.lookup('style')).toBeNull();
    const meta = r.lookup('Lagerung')!;
    expect(meta.title).toBe('Dekubitus');
    expect(meta.anchor).toBe('Prophylaxe');
    expect(r.lookup('Dekubitus')!.suggestions).toEqual(['Dekubitusprophylaxe']);
    r.close();
  });
  it('lehnt fremde Dateien ab', () => {
    const bad = path.join(dir, 'kaputt.bin');
    fs.writeFileSync(bad, Buffer.alloc(200));
    expect(() => new ZimReader(bad)).toThrow(/keine ZIM-Datei/);
  });
  it('Dienst: Kurzfassung, Quelle, nichts gefunden', () => {
    process.env.JARVIS_KIWIX_ROOT = dir;
    const logs: string[] = [];
    const w = createWiki((...a) => logs.push(a.join(' ')));
    expect(w.status()).toEqual({ available: true, packages: ['Wikipedia Medizin (Okt. 2026)'] });
    const hit = w.lookup('Dekubitus')!;
    expect(hit.source).toBe('Wikipedia Medizin (Okt. 2026)');
    expect(hit.spoken).toMatch(/^Ein Dekubitus ist eine lokal begrenzte Schädigung/);
    expect(w.lookup('Xylophon')).toBeNull();
    const sec = w.lookup('Lagerung')!;
    expect(sec.section).toBe('Prophylaxe');
    expect(sec.spoken).toBe('Lagerung alle 2 Stunden');
    expect(logs.some((l) => /nicht gefunden/.test(l))).toBe(true);
    w.close();
    delete process.env.JARVIS_KIWIX_ROOT;
  });

  const real = path.join(process.env.LOCALAPPDATA || '', 'HabibiJarvis', 'kiwix', 'wikipedia_de_medicine_nopic_2026-10.zim');
  it.skipIf(!fs.existsSync(real))('echtes Medizin-Paket (falls vorhanden)', () => {
    const r = new ZimReader(real);
    const t0 = Date.now();
    const hit = r.lookup('Dekubitus')!;
    expect(hit.title).toBe('Dekubitus');
    const secs = htmlToSections(hit.html, hit.title);
    expect(leadParagraph(secs).length).toBeGreaterThan(80);
    expect(JSON.stringify(secs)).not.toMatch(/\{\{\{/);
    expect(Date.now() - t0).toBeLessThan(15_000);
    const pro = r.lookup('Dekubitusprophylaxe')!;
    expect(pro.title).toBe('Dekubitus');
    expect(pro.anchor).toBe('Vorbeugung');
    r.close();
  });
});
