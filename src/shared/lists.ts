// Aufgaben- und Einkaufsliste: Sprachbefehle erkennen – ohne KI, sofort und offline.
// „Setz Milch und Brot auf die Einkaufsliste“, „Was steht auf meiner Einkaufsliste?“, „Milch ist gekauft“ …

export type ListName = 'aufgaben' | 'einkauf';

export interface ListItem {
  id: string;
  list: ListName;
  text: string;
  done: boolean;
  createdAt: number;
  doneAt?: number;
}

export type ListCommand =
  | { op: 'add'; list: ListName; items: string[] }
  | { op: 'show'; list: ListName }
  | { op: 'done'; list: ListName | null; item: string }
  | { op: 'remove'; list: ListName | null; item: string }
  | { op: 'clear'; list: ListName; onlyDone: boolean };

export const LIST_LABEL: Record<ListName, string> = { aufgaben: 'Aufgabenliste', einkauf: 'Einkaufsliste' };

const SHOP = 'einkaufs-?liste|einkaufszettel|einkaufen-?liste';
const TASK = 'aufgaben-?liste|aufgaben|to-?do-?liste|to-?dos?|erledigungen';
const LISTWORD = `(${SHOP}|${TASK})`;

function whichList(word: string): ListName {
  return new RegExp(`^(${SHOP})$`, 'i').test(word.trim()) ? 'einkauf' : 'aufgaben';
}

/** „Milch, Brot und 2 Äpfel“ → [„Milch“, „Brot“, „2 Äpfel“] */
export function splitItems(s: string): string[] {
  return s
    .replace(/[.!?]+$/, '')
    .split(/\s*(?:,|;|\bsowie\b|\bund\b|\bplus\b)\s*/i)
    .map((x) => x.replace(/^(noch|bitte|auch|mal|ein paar|etwas)\s+/i, '').replace(/\s+(bitte|noch|auch)$/i, '').trim())
    .filter((x) => x.length > 0 && x.length <= 120)
    .slice(0, 30)
    .map((x) => x.charAt(0).toUpperCase() + x.slice(1));
}

/** Erkennt einen Listen-Befehl oder gibt null zurück (dann antwortet die KI normal). */
export function parseListCommand(input: string): ListCommand | null {
  const t = input.trim().replace(/^(jarvis|hey jarvis)[,!]?\s*/i, '').replace(/\s+/g, ' ');
  if (t.length > 300) return null;
  let m: RegExpMatchArray | null;

  // Anzeigen: „Was steht auf meiner Einkaufsliste?“, „Zeig/Lies mir die Aufgaben“, „Was muss ich einkaufen?“
  if (/^was (muss|soll) ich (noch )?einkaufen\b/i.test(t)) return { op: 'show', list: 'einkauf' };
  if (/^was (muss|soll) ich (heute )?(noch )?(erledigen|tun|machen)\b/i.test(t)) return { op: 'show', list: 'aufgaben' };
  if ((m = t.match(new RegExp(`^(?:was steht|was ist|zeig\\w*|lies|sag)\\b.*\\b${LISTWORD}\\b`, 'i')))) {
    if (!/\b(auf|in|zu)\s+(die|meine|der|meiner)?\s*\S*$/i.test(t) || /^(was|zeig|lies|sag)/i.test(t)) return { op: 'show', list: whichList(m[1]) };
  }

  // Leeren: „Einkaufsliste leeren“, „Lösch die erledigten Aufgaben“
  if ((m = t.match(new RegExp(`^(?:(?:leer\\w*|lösch\\w*)\\s+(?:die\\s+|meine\\s+)?(erledigten\\s+)?(?:einträge\\s+(?:der|auf der)\\s+)?${LISTWORD}|${LISTWORD}\\s+(?:leeren|löschen))\\b`, 'i')))) {
    const word = m[2] ?? m[3];
    return { op: 'clear', list: whichList(word), onlyDone: !!m[1] };
  }

  // Hinzufügen: „Setz/Schreib/Pack/Füg Milch und Brot auf/zur Einkaufsliste (hinzu)“
  if (
    (m = t.match(
      new RegExp(
        `^(?:bitte\\s+)?(?:setz\\w*|schreib\\w*|pack\\w*|tu|tue|füg\\w*|nimm|trag\\w*|notier\\w*)\\s+(.+?)\\s+(?:auf|zu|zur|in|an)\\s+(?:die|meine|der|meiner|den|meinen)?\\s*${LISTWORD}(?:\\s+(?:hinzu|dazu|auf|ein|bitte))*[.!]?$`,
        'i'
      )
    ))
  ) {
    const items = splitItems(m[1]);
    return items.length ? { op: 'add', list: whichList(m[2]), items } : null;
  }
  // „Auf die Einkaufsliste: Milch, Brot“ / „Einkaufsliste: Milch“ / „Zur Aufgabenliste hinzufügen: Steuer machen“
  if ((m = t.match(new RegExp(`^(?:(?:auf|zu|zur|in)\\s+(?:die|meine|der|meiner)?\\s*)?${LISTWORD}(?:\\s+hinzufügen)?\\s*:\\s*(.+)$`, 'i')))) {
    const items = splitItems(m[2]);
    return items.length ? { op: 'add', list: whichList(m[1]), items } : null;
  }
  // „Wir brauchen Milch“ / „Ich brauche noch Brot und Eier“ → Einkaufsliste
  if ((m = t.match(/^(?:wir brauchen|ich brauche)\s+(?:noch\s+)?(.+?)[.!]?$/i)) && !/\?$/.test(t) && m[1].split(' ').length <= 12) {
    const items = splitItems(m[1]);
    return items.length ? { op: 'add', list: 'einkauf', items } : null;
  }

  // Abhaken: „Hak Milch ab“, „Streich Brot (von der Einkaufsliste)“, „Milch ist gekauft/erledigt“, „Ich habe die Steuer erledigt“
  if ((m = t.match(new RegExp(`^(?:hak\\w*|streich\\w*)\\s+(.+?)(?:\\s+(?:von|auf)\\s+(?:der|meiner)\\s+${LISTWORD})?\\s*(?:ab|durch)?[.!]?$`, 'i')))) {
    return { op: 'done', list: m[2] ? whichList(m[2]) : null, item: m[1].replace(/^(die|den|das)\s+/i, '') };
  }
  if ((m = t.match(/^(.+?)\s+(?:ist|sind)\s+(?:jetzt\s+)?(gekauft|erledigt|besorgt|fertig|gemacht)[.!]?$/i))) {
    return { op: 'done', list: /gekauft|besorgt/i.test(m[2]) ? 'einkauf' : null, item: m[1].replace(/^(die|den|das)\s+/i, '') };
  }
  // Entfernen: „Nimm Milch von der Einkaufsliste“, „Lösch Brot von der Einkaufsliste“
  if ((m = t.match(new RegExp(`^(?:nimm|lösch\\w*|entfern\\w*)\\s+(.+?)\\s+(?:von|aus)\\s+(?:der|meiner|den|meinen)?\\s*${LISTWORD}(?:\\s+(?:weg|runter))?[.!]?$`, 'i')))) {
    return { op: 'remove', list: whichList(m[2]), item: m[1].replace(/^(die|den|das)\s+/i, '') };
  }
  return null;
}

/** Fragt der Benutzer nach seinen Listen? (dann bekommt die KI die Listen mit) */
export const isListQuestion = (t: string) => new RegExp(`\\b${LISTWORD}\\b|\\beinkauf\\w*`, 'i').test(t);

/** Einfacher Vergleich für „Milch ist gekauft“ → Eintrag „Milch (1 Liter)“ */
export function matchItem(items: ListItem[], name: string): ListItem | undefined {
  const n = name.toLowerCase().trim();
  return (
    items.find((i) => i.text.toLowerCase() === n) ??
    items.find((i) => i.text.toLowerCase().startsWith(n) || n.startsWith(i.text.toLowerCase())) ??
    items.find((i) => i.text.toLowerCase().includes(n) || n.includes(i.text.toLowerCase()))
  );
}

/** „Milch, Brot und Eier“ */
export function joinDe(items: string[]) {
  return items.length <= 1 ? items.join('') : items.slice(0, -1).join(', ') + ' und ' + items[items.length - 1];
}
