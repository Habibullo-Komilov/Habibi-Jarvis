// 0.46: Wunschliste – „Jarvis, merk dir als Wunsch: …“. Jarvis ändert seinen Programmcode NICHT selbst;
// er sammelt Wünsche in %APPDATA%\Habibi Jarvis\wuensche.md, die Claude Code in der nächsten Sitzung liest.

export type WishCommand = { kind: 'add'; text: string } | { kind: 'list' };

export function parseWishCommand(text: string): WishCommand | null {
  const t = text
    .trim()
    .replace(/^(hey|hallo|ok(ay)?|herr|ha)?[,.!]?\s*(jarvis|jarwis|javis)[,!.:]?\s*/i, '')
    .replace(/[.!]+$/, '')
    .trim();
  const low = t.toLowerCase();
  if (/^(lies|zeig|nenn)( mir)? (alle )?meine wünsche( vor)?$|^was (sind|habe ich als) (meine )?wünsche|^meine wünsche$/.test(low)) return { kind: 'list' };
  const m =
    t.match(/^(?:merk(?:e)?\s+dir\s+als\s+wunsch|neuer\s+wunsch|wunsch|notier(?:e)?\s+als\s+wunsch|schreib(?:e)?\s+auf\s+die\s+wunschliste)\s*[:,]?\s*(.{3,500})$/i) ??
    t.match(/^ich\s+wünsche\s+mir,?\s+(?:dass\s+)?(?:du\s+)?(.{3,500})$/i);
  if (!m) return null;
  return { kind: 'add', text: m[1].trim().replace(/^(dass|das)\s+/i, '').replace(/^\p{Ll}/u, (c) => c.toUpperCase()) };
}

/** Zeile für die Datei: „- 03.12.2026 21:40 – Text“ (eine Zeile, ohne Steuerzeichen) */
export function wishLine(text: string, at = new Date()): string {
  const clean = text.replace(/[\r\n\t]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 500);
  const d = at.toLocaleString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  return `- ${d} – ${clean}`;
}

export const WISH_FILE_HEADER = '# Wünsche an Jarvis\n\nGesammelt per Sprache („Jarvis, merk dir als Wunsch: …“). Claude Code liest diese Liste in der nächsten Sitzung.\n\n';
