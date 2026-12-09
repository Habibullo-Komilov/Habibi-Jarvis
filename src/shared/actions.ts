// Erkennt Aktions-Vorschläge von Jarvis („```jarvis-aktion {…}```“) in einer Antwort und prüft sie streng.
// Ausgeführt wird eine Aktion nur, wenn der Benutzer auf die Karte klickt – diese Datei entscheidet nur, ob sie gültig ist.
import type { JarvisAction } from './types';

const BLOCK = /```\s*jarvis-aktion\s*\n?([\s\S]*?)```/gi;

export function extractActions(text: string): { clean: string; actions: JarvisAction[]; invalid: number } {
  const actions: JarvisAction[] = [];
  let invalid = 0;
  const clean = text
    .replace(BLOCK, (_m, body: string) => {
      try {
        const a = validateAction(JSON.parse(body.trim()));
        if (a) actions.push(a);
        else invalid++;
      } catch {
        invalid++;
      }
      return '';
    })
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  return { clean, actions, invalid };
}

const EMAIL = /^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]{2,}$/;
const DATETIME = /^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}(:\d{2})?)?$/;
const str = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '');

/** Gibt eine bereinigte Aktion zurück oder null, wenn etwas nicht stimmt. */
export function validateAction(a: any): JarvisAction | null {
  if (!a || typeof a !== 'object') return null;
  if (a.typ === 'email') {
    const an = str(a.an, 200);
    const betreff = str(a.betreff, 300);
    const text = typeof a.text === 'string' ? a.text.slice(0, 20000) : '';
    if (!EMAIL.test(an) || !text.trim()) return null;
    const antwortAuf = str(a.antwortAuf, 64);
    return { typ: 'email', an, betreff: betreff || '(kein Betreff)', text, ...(antwortAuf && /^[\w-]+$/.test(antwortAuf) ? { antwortAuf } : {}) };
  }
  if (a.typ === 'termin') {
    const titel = str(a.titel, 300);
    const start = str(a.start, 25);
    const ende = str(a.ende, 25);
    if (!titel || !DATETIME.test(start) || (ende && !DATETIME.test(ende))) return null;
    if (ende && Date.parse(ende) < Date.parse(start)) return null;
    const ganztags = a.ganztags === true || start.length === 10;
    const ort = str(a.ort, 300);
    return { typ: 'termin', titel, start, ...(ende ? { ende } : {}), ...(ort ? { ort } : {}), ganztags };
  }
  if (a.typ === 'kontakt') {
    const name = str(a.name, 60);
    if (!name) return null;
    const telefon = str(a.telefon, 20).replace(/[^\d+]/g, '');
    const email = str(a.email, 120).toLowerCase();
    const beziehung = str(a.beziehung, 40);
    return {
      typ: 'kontakt',
      name,
      notfall: a.notfall === true,
      ...(beziehung ? { beziehung } : {}),
      ...(/^\+?\d{6,15}$/.test(telefon) ? { telefon } : {}),
      ...(EMAIL.test(email) ? { email } : {})
    };
  }
  if (a.typ === 'erinnerung') {
    const text = str(a.text, 300);
    const wann = str(a.wann, 25);
    if (!text || !DATETIME.test(wann)) return null;
    const out: Extract<JarvisAction, { typ: 'erinnerung' }> = { typ: 'erinnerung', text, wann, frist: a.frist === true };
    if (['täglich', 'wöchentlich', 'stündlich'].includes(a.wiederholen)) {
      out.wiederholen = a.wiederholen;
      out.frist = false; // Fristen wiederholen sich nicht
      if (a.wiederholen === 'stündlich') {
        const h = Math.round(Number(a.stunden) || 2);
        out.stunden = Math.max(1, Math.min(12, h));
        const von = str(a.von, 5);
        const bis = str(a.bis, 5);
        if (/^\d{1,2}:\d{2}$/.test(von)) out.von = von;
        if (/^\d{1,2}:\d{2}$/.test(bis)) out.bis = bis;
      }
    }
    if (a.art === 'medikament' || a.art === 'wasser') out.art = a.art;
    return out;
  }
  return null;
}
