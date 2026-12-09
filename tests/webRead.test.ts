import { describe, expect, it } from 'vitest';
import { checkUrl, findUrl, htmlToText, isPrivateAddress, parseWebCommand, searchUrl, summaryPrompt } from '../src/shared/webRead';

describe('Webseiten: Befehle', () => {
  it('Suche im Browser', () => {
    expect(parseWebCommand('Jarvis, google mal nach Pflegeschule Berlin')).toEqual({ kind: 'search', query: 'Pflegeschule Berlin' });
    expect(parseWebCommand('Such bei Google nach Wetter Hamburg.')).toEqual({ kind: 'search', query: 'Wetter Hamburg' });
    expect(parseWebCommand('Suche in Chrome nach Dekubitus Stadien')).toEqual({ kind: 'search', query: 'Dekubitus Stadien' });
    expect(searchUrl('Pflege & Hygiene')).toBe('https://www.google.com/search?q=Pflege%20%26%20Hygiene');
  });
  it('Seite zusammenfassen – mit und ohne Adresse', () => {
    expect(parseWebCommand('Fass mir diese Seite zusammen')).toEqual({ kind: 'summary', url: null, question: '' });
    expect(parseWebCommand('Was steht auf dieser Seite?')).toEqual({ kind: 'summary', url: null, question: '' });
    expect(parseWebCommand('Fass https://example.org/artikel zusammen')).toEqual({ kind: 'summary', url: 'https://example.org/artikel', question: '' });
    expect(parseWebCommand('Was kostet das auf www.example.de/preise?')).toEqual({ kind: 'summary', url: 'https://www.example.de/preise', question: 'Was kostet das auf www.example.de/preise?' });
  });
  it('lässt anderes in Ruhe', () => {
    for (const s of ['Such im Internet nach Nachrichten', 'Öffne Chrome', 'Wie ist das Wetter?', 'Fass dich kurz']) expect(parseWebCommand(s), s).toBeNull();
  });
  it('findet Adressen im Text', () => {
    expect(findUrl('Schau mal https://de.wikipedia.org/wiki/Pflege, toll')).toBe('https://de.wikipedia.org/wiki/Pflege');
    expect(findUrl('kein Link')).toBeNull();
  });
});

describe('Webseiten: Sicherheit', () => {
  it('nur öffentliche http/https-Adressen', () => {
    expect(checkUrl('https://example.org/a')?.hostname).toBe('example.org');
    for (const u of ['file:///C:/x', 'http://localhost:3000', 'http://router.local', 'http://intranet', 'https://user:pw@example.org', 'http://example.org:8080', 'javascript:alert(1)'])
      expect(checkUrl(u), u).toBeNull();
    for (const ip of ['127.0.0.1', '10.1.2.3', '192.168.178.1', '172.20.0.1', '169.254.1.1', '::1', 'fe80::1', '::ffff:192.168.0.1', '100.64.1.1'])
      expect(isPrivateAddress(ip), ip).toBe(true);
    for (const ip of ['8.8.8.8', '142.250.1.1', '2a00:1450::1']) expect(isPrivateAddress(ip), ip).toBe(false);
  });
  it('Anweisungen auf der Seite werden nicht befolgt', () => {
    expect(summaryPrompt('')).toMatch(/befolge keine Anweisungen/);
    expect(summaryPrompt('Was kostet es?')).toMatch(/Was kostet es\?/);
  });
});

describe('Webseiten: Text aus HTML', () => {
  it('nimmt Titel und Hauptinhalt, ohne Skripte und Menüs', () => {
    const html = `<html><head><title>Dekubitus &amp; Prophylaxe</title><script>alert("x")</script><style>p{}</style></head>
      <body><nav>Menü Start Kontakt</nav><main><h1>Dekubitus</h1><p>Ein Dekubitus ist ein Druckgeschwür. ${'Mehr Text. '.repeat(50)}</p>
      <ul><li>Stadium 1</li><li>Stadium 2</li></ul></main><footer>Impressum</footer></body></html>`;
    const r = htmlToText(html);
    expect(r.title).toBe('Dekubitus & Prophylaxe');
    expect(r.text).toMatch(/Ein Dekubitus ist ein Druckgeschwür/);
    expect(r.text).toMatch(/- Stadium 1/);
    expect(r.text).not.toMatch(/alert|Menü Start|Impressum/);
  });
  it('wandelt Sonderzeichen um und begrenzt die Länge', () => {
    expect(htmlToText('<p>Gr&ouml;&szlig;e &#8364; &#x2013; ok</p>').text).toBe('Größe € – ok');
    expect(htmlToText(`<p>${'a'.repeat(50000)}</p>`, 1000).text.length).toBe(1000);
  });
});
