// 0.81 (GitHub-Liste B, Idee aus markdown-here): E-Mail-Entwürfe formatiert (fett, kursiv, Aufzählungen, Links, Signatur).
// Es entsteht eine Nachricht mit Text- UND HTML-Teil; alles wird maskiert (kein fremdes HTML). Senden bleibt nur per Klick. Reine Logik (testbar).

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

function inline(s: string): string {
  return esc(s)
    .replace(/\*\*([^*\n]+)\*\*/g, '<b>$1</b>')
    .replace(/(^|[\s(])\*([^*\n]+)\*(?=[\s).,!?:;]|$)/g, '$1<i>$2</i>')
    .replace(/\[([^\]\n]+)\]\((https:\/\/[^\s)]+)\)/g, '<a href="$2">$1</a>')
    .replace(/(^|[\s(])(https:\/\/[^\s<)]+)/g, '$1<a href="$2">$2</a>');
}

/** Text mit einfacher Markdown-Schreibweise → sauberes HTML (Absätze, Listen, fett, kursiv, Links, Signatur) */
export function mailHtml(body: string, signature = ''): string {
  const blocks = body.replace(/\r/g, '').trim().split(/\n{2,}/);
  const out: string[] = [];
  for (const b of blocks) {
    const lines = b.split('\n');
    if (lines.every((l) => /^\s*[-*•]\s+/.test(l))) out.push('<ul>' + lines.map((l) => `<li>${inline(l.replace(/^\s*[-*•]\s+/, ''))}</li>`).join('') + '</ul>');
    else if (lines.every((l) => /^\s*\d+[.)]\s+/.test(l))) out.push('<ol>' + lines.map((l) => `<li>${inline(l.replace(/^\s*\d+[.)]\s+/, ''))}</li>`).join('') + '</ol>');
    else if (/^#{1,3}\s+/.test(lines[0]) && lines.length === 1) out.push(`<p><b>${inline(lines[0].replace(/^#{1,3}\s+/, ''))}</b></p>`);
    else out.push(`<p>${lines.map(inline).join('<br>')}</p>`);
  }
  const sig = signature.trim() ? `<p style="color:#555">--<br>${signature.trim().split(/\r?\n/).map(inline).join('<br>')}</p>` : '';
  return `<div style="font-family:Segoe UI,Arial,sans-serif;font-size:14px;line-height:1.5;color:#222">${out.join('')}${sig}</div>`;
}

/** Gleicher Text ohne Markdown-Zeichen (für den reinen Text-Teil) */
export function mailPlain(body: string, signature = ''): string {
  const t = body
    .replace(/\r/g, '')
    .replace(/\*\*([^*\n]+)\*\*/g, '$1')
    .replace(/(^|[\s(])\*([^*\n]+)\*(?=[\s).,!?:;]|$)/g, '$1$2')
    .replace(/\[([^\]\n]+)\]\((https:\/\/[^\s)]+)\)/g, '$1 ($2)')
    .replace(/^#{1,3}\s+/gm, '')
    .replace(/^\s*[*•]\s+/gm, '- ')
    .trim();
  return signature.trim() ? `${t}\n\n-- \n${signature.trim()}` : t;
}

/** Signatur prüfen: höchstens 6 Zeilen à 100 Zeichen */
export function cleanSignature(s: unknown): string {
  if (typeof s !== 'string') return '';
  return s
    .replace(/\r/g, '')
    .split('\n')
    .map((l) => l.slice(0, 100))
    .slice(0, 6)
    .join('\n')
    .trim();
}
