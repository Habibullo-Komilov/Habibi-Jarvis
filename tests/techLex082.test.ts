import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { clip, docLead, findEntry, htmlText, parseTechCommand, techPackage, techSpoken } from '../src/shared/techLex';
import { ZimReader } from '../src/main/zimReader';

describe('0.82 Technik-Lexikon – Befehle', () => {
  it('erkennt Pakete und Begriffe', () => {
    expect(parseTechCommand('Technik-Lexikon')).toEqual({ kind: 'open' });
    expect(parseTechCommand('Technik-Lexikon Python print')).toEqual({ kind: 'lookup', pkg: 'python', term: 'print' });
    expect(parseTechCommand('Jarvis, schlag in CSS flex nach.')).toEqual({ kind: 'lookup', pkg: 'css', term: 'flex' });
    expect(parseTechCommand('Was ist Get-ChildItem in PowerShell?')).toEqual({ kind: 'lookup', pkg: 'powershell', term: 'Get-ChildItem' });
    expect(parseTechCommand('Was macht git commit?')).toEqual({ kind: 'lookup', pkg: 'git', term: 'git commit' });
    expect(parseTechCommand('Was ist map in JS?')).toEqual({ kind: 'lookup', pkg: 'javascript', term: 'map' });
    expect(parseTechCommand('Was ist Dekubitus?')).toBeNull();
    expect(techPackage('Linux')?.key).toBe('bash');
  });
  it('Text, Kürzen, Eintrag finden, Vorlesen', () => {
    expect(htmlText('<p>a &lt;b&gt;</p><script>x</script><dd>c</dd>')).toBe('a <b>\nc');
    expect(clip('Satz eins. Satz zwei. ' + 'x'.repeat(50), 30)).toBe('Satz eins. Satz zwei. …');
    const html = '<dl><dt id="print"><code>print(*objects)</code></dt><dd><p>Print objects to the text stream file.</p></dd></dl>';
    expect(findEntry(html, 'print()')).toMatch(/^print\(\*objects\)\nPrint objects to the text stream file\./);
    expect(findEntry(html, 'len')).toBeNull();
    const two = '<dl><dt id="print">print()</dt><dd>Print objects.</dd></dl><dl><dt id="property">class property</dt><dd>Return a property attribute.</dd></dl>';
    expect(findEntry(two, 'print')).toBe('print()\nPrint objects.');
    expect(docLead('<p>Baseline Widely available</p><p>This feature is well established and works across many devices and browser versions. It’s been available across browsers since September 2015.</p><p>The flex shorthand property sets how a flex item will grow or shrink.</p>')).toBe('The flex shorthand property sets how a flex item will grow or shrink.');
    expect(techSpoken('Mit `print` gibst du Text aus. Beispiel:\n```py\nprint(1)\n```')).toBe('Mit gibst du Text aus.');
  });
});

const dd = path.join(process.env.LOCALAPPDATA ?? '', 'HabibiJarvis', 'kiwix', 'devdocs');
const have = (p: string) => fs.existsSync(dd) && fs.readdirSync(dd).some((f) => f.startsWith(`devdocs_en_${p}_`));
describe.skipIf(!have('python'))('0.82 Technik-Lexikon – echte Pakete', () => {
  it('Python „print“ steht auf einer Sammelseite und wird per Volltext gefunden', () => {
    const f = fs.readdirSync(dd).find((x) => x.startsWith('devdocs_en_python_'))!;
    const r = new ZimReader(path.join(dd, f));
    const hit = r.scan((title, html) => {
      const x = findEntry(html, 'print');
      return x ? { title, x } : null;
    });
    r.close();
    expect(hit?.x).toMatch(/print\(/);
  });
});
