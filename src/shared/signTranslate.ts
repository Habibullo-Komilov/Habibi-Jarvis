// 0.93: Gebärdensprache anzeigen – erster praktischer Schritt: Satz sichtbar zeigen, ehrlich warnen
// („externer Online-Übersetzer“), erst nach Klick sign.mt im Browser öffnen. Kein Senden ohne sichtbaren Satz.
// DGS (gsg) ist bei sign.mt noch im Aufbau („Coming Soon“); Schweizer DSGS (sgg) ist der beschriftete Ausweichweg.

export type SignTarget = 'gsg' | 'sgg';

export const SIGN_TARGETS: Record<SignTarget, { label: string; note: string }> = {
  gsg: { label: 'Deutsche Gebärdensprache (DGS)', note: 'Bei sign.mt noch im Aufbau – manche Sätze gehen noch nicht.' },
  sgg: { label: 'Schweizer Gebärdensprache (DSGS)', note: 'Ausweichweg: ähnliche, aber nicht gleiche Gebärden wie DGS.' }
};

const clean = (t: string) =>
  t
    .trim()
    .replace(/^(?:hey\s+)?(?:jarvis|jarwis|javis)[,.!:]?\s*/i, '')
    .trim();

/** „Zeig mir in Gebärdensprache: …“ · „Gebärdensprache: …“ · „Zeig … in Gebärdensprache“ */
export function parseSignCommand(text: string): string | null {
  const t = clean(text);
  const m =
    /^(?:zeig(?:e)?(?: mir)? (?:das |es )?in gebärdensprache|in gebärdensprache zeigen|gebärdensprache|zeige in gebärdensprache)\s*[:\-]?\s*(.+)$/i.exec(t) ||
    /^zeig(?:e)?(?: mir)?\s+(.+?)\s+in gebärdensprache$/i.exec(t);
  if (!m) return null;
  const sentence = m[1].trim().replace(/^[„"']|[“"'.!?]+$/g, '').trim();
  if (sentence.length < 2 || sentence.length > 300) return null;
  return sentence;
}

/** sign.mt-Adresse bauen (Deutsch → Gebärdensprache). Nur https, nur sign.mt. */
export function signMtUrl(sentence: string, target: SignTarget = 'gsg'): string {
  const q = new URLSearchParams({ spl: 'de', sgl: target, text: sentence.slice(0, 300) });
  return `https://sign.mt/?${q.toString()}`;
}

/** Prüfung im Hauptprozess: nur sign.mt über https öffnen */
export function isSignMtUrl(raw: string): boolean {
  try {
    const u = new URL(raw);
    return u.protocol === 'https:' && (u.hostname === 'sign.mt' || u.hostname === 'www.sign.mt');
  } catch {
    return false;
  }
}
