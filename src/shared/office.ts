// 0.36 (Fahrplan k/o): „Erstelle eine Präsentation über …“ / „Schreib eine Ausarbeitung über …“.
// Reine Logik: Satz erkennen, Auftrag an die KI formulieren, Antwort in eine Gliederung zerlegen.
// Die Dateien baut der Hauptprozess (main/office.ts) – kostenlos, ohne Zusatzdienste.

import { SHEET_PROMPT } from './sheet';

export type OfficeKind = 'pptx' | 'docx' | 'xlsx';

export type OfficeTemplate = 'pflege' | 'business';

/** 0.99: prozedurale Grafik je Abschnitt (main/officeGraphics.ts zeichnet sie als PNG) */
export type GraphicKind = 'herz' | 'lunge' | 'kreuz' | 'kalender' | 'diagramm' | 'buch' | 'waage' | 'keine';
export const GRAPHIC_KINDS: GraphicKind[] = ['herz', 'lunge', 'kreuz', 'kalender', 'diagramm', 'buch', 'waage', 'keine'];

/** 0.99: Grafik nach Stichworten im Abschnittstitel und den Stichpunkten wählen */
export function graphicForSection(title: string, bullets: string[] = []): GraphicKind {
  const t = `${title} ${bullets.join(' ')}`.toLowerCase();
  if (/herz|kreislauf|blutdruck|puls|kardi/.test(t)) return 'herz';
  if (/lunge|atmung|atem|asthma|copd|sauerstoff/.test(t)) return 'lunge';
  if (/hygiene|infektion|desinfektion|keim|virus|bakteri|schutz/.test(t)) return 'kreuz';
  if (/ernährung|gewicht|essen|diät|kalorien|bmi|trinken/.test(t)) return 'waage';
  if (/plan|ablauf|termin|dienstplan|schritt|reihenfolge|woche|tag/.test(t)) return 'kalender';
  if (/zahl|vergleich|statistik|prozent|kosten|preis|budget|einnahme|ausgabe/.test(t)) return 'diagramm';
  if (/lern|examen|prüfung|wissen|schule|ausbildung|buch|karte/.test(t)) return 'buch';
  return 'keine';
}

/** Pflege-, Schul- und Medizinthemen → Vorlage „pflege“, sonst „business“ */
export function chooseTemplate(topic: string): OfficeTemplate {
  return /pflege|krank|medizin|patient|schule|ausbildung|lernen|asthma|diabetes|dekubitus|anatom|herz|lunge|wunde|hygiene|medikament|therapie|biologie|referat|unterricht|gesund/i.test(topic) ? 'pflege' : 'business';
}

export interface Outline {
  title: string;
  /** lists[i] = Zeile war ein Stichpunkt („- “), sonst Absatz */
  sections: { title: string; bullets: string[]; lists?: boolean[]; notes?: string; graphic?: GraphicKind; imageFile?: string }[];
  /** 0.38: Vorlage – Pflege/Schule oder Business */
  template?: OfficeTemplate;
  /** 0.83: im „Mein Business-Design“ bauen */
  brand?: boolean;
  /** 0.87: Ergebnis der zweiten Prüfung (nur für die Vorschau) */
  review?: string[];
}

/** Satz → Auftrag oder null */
export function parseOfficeCommand(text: string): { kind: OfficeKind; topic: string } | null {
  const t = text
    .trim()
    .replace(/^(hey\s+)?jarvis[,!.:]?\s*/i, '')
    .replace(/[.!?]+$/, '')
    .trim();
  // 0.99: Excel – „Erstelle eine Excel-Tabelle über X“, „Mach eine Tabelle zu X“, „Excel über X“
  const xl = t.match(/^(?:bitte\s+)?(?:(?:erstell(?:e)?|mach(?:e)?|bau(?:e)?|schreib(?:e)?)\s+(?:mir\s+)?(?:bitte\s+)?(?:eine|ne|einen)?\s*)?(?:excel(?:-?\s?tabelle|-?\s?datei|-?\s?liste)?|tabelle(?:\s+in\s+excel)?)\s+(?:zum thema|mit dem thema|über|zur|zum|zu|für|mit)\s+(.{2,120})$/i);
  if (xl) return { kind: 'xlsx', topic: tidyTopic(xl[1]).replace(/^(meinen|meine|mein|einen|eine)\s+/i, '').trim() };
  const pp = t.match(/^(?:bitte\s+)?(?:erstell(?:e)?|mach(?:e)?|bau(?:e)?|schreib(?:e)?)\s+(?:mir\s+)?(?:bitte\s+)?(?:eine|ne|einen)?\s*(?:präsentation|praesentation|powerpoint(?:-präsentation)?|folien|vortrag)\s+(?:zum thema|mit dem thema|über|zur|zum|zu|für)\s+(.{2,120})$/i);
  if (pp) return { kind: 'pptx', topic: tidyTopic(pp[1]) };
  const wd = t.match(/^(?:bitte\s+)?(?:schreib(?:e)?|erstell(?:e)?|mach(?:e)?|verfass(?:e)?)\s+(?:mir\s+)?(?:bitte\s+)?(?:eine|ein|einen|ne)?\s*(?:ausarbeitung|hausarbeit|aufsatz|bericht|referat|zusammenfassung|text|dokument|word-dokument|word-datei|facharbeit|handout)\s+(?:zum thema|mit dem thema|über|zur|zum|zu|für)\s+(.{2,120})$/i);
  if (wd) return { kind: 'docx', topic: tidyTopic(wd[1]) };
  return null;
}

function tidyTopic(s: string) {
  return s
    .replace(/\s+(in|als)\s+(word|powerpoint|excel)$/i, '')
    .replace(/\s+(bitte|danke)$/i, '')
    .trim();
}

/** Anweisung an die KI – festes, leicht zerlegbares Format (keine JSON-Fehler möglich) */
export function officeSystemPrompt(kind: OfficeKind): string {
  // 0.99: Excel nutzt die Tabellen-Anweisung aus sheet.ts
  if (kind === 'xlsx') return SHEET_PROMPT;
  const common =
    'Antworte auf Deutsch, sachlich und richtig, ohne Einleitung oder Schlusssatz außerhalb des Formats. Keine Emojis, keine Links, kein Markdown außer dem Format.';
  return kind === 'pptx'
    ? `Du erstellst den Inhalt einer Präsentation. Format genau so:\n# Titel der Präsentation\n## Folientitel\n- Stichpunkt\n- Stichpunkt\nNotiz: zwei bis drei Sätze, was der Vortragende dazu sagt\nBild: ein Stichwort für ein passendes Bild (optional, nur ein Wort, z. B. Herz)\nGenau 7 Abschnitte (## …) – die Titelfolie macht Jarvis selbst, zusammen also 8 Folien: erster Abschnitt Überblick, vorletzte Fazit, LETZTER Abschnitt heißt „Quellen“: nur Quellen mit vollständiger https-Adresse, die du sicher kennst (z. B. Seiten von Fachgesellschaften, Leitlinien, Gesundheitsämtern), je Zeile „Name – https://…“. Erfinde NIE Bücher oder Links; wenn du keine sichere Adresse kennst, schreibe nur „- keine“. Je Folie 3 bis 5 Stichpunkte, höchstens 6, je höchstens 10 Wörter. Jede Folie außer Quellen hat genau eine Zeile „Notiz: …“ und darf eine Zeile „Bild: …“ haben. Bei medizinischen Themen keine Dosierungen als Anweisung. ${common}`
    : `Du schreibst eine gut gegliederte Ausarbeitung. Format genau so:\n# Titel\n## Überschrift\nAbsatz in ganzen Sätzen.\nEinleitung, 3 bis 5 Hauptteile, Fazit. Insgesamt etwa 600 bis 900 Wörter. Aufzählungen nur mit „- “. Wo es passt, schreibe Angaben als „Begriff: Erklärung“ – Jarvis macht daraus eine Tabelle. ${common}`;
}

export function officeUserPrompt(kind: OfficeKind, topic: string): string {
  if (kind === 'xlsx') return `Tabelle für: ${topic}`;
  return kind === 'pptx' ? `Thema der Präsentation: ${topic}` : `Thema der Ausarbeitung: ${topic}`;
}

const strip = (s: string) =>
  s
    .replace(/\*\*|__|`/g, '')
    .replace(/^\s*\d+[.)]\s+/, '')
    .trim();

/** KI-Antwort → Gliederung. Fehlt „#“, wird das Thema als Titel genommen. */
export function parseOutline(ai: string, topic: string, maxSections = 20): Outline {
  const out: Outline = { title: '', sections: [] };
  let cur: Outline['sections'][number] | null = null;
  for (const raw of ai.replace(/\r\n?/g, '\n').split('\n')) {
    const line = raw.trim();
    if (!line || /^```/.test(line)) continue;
    const h1 = line.match(/^#\s+(.+)/);
    const h2 = line.match(/^#{2,3}\s+(.+)/);
    const note = line.match(/^(?:>\s*)?(?:notiz|sprechernotiz|notes?)\s*:\s*(.+)/i);
    if (note && cur) {
      cur.notes = (cur.notes ? cur.notes + ' ' : '') + strip(note[1]);
      continue;
    }
    // 0.99: „Bild: <stichwort>“ – nur das Stichwort merken (kein Pfad), Jarvis sucht ein eigenes Bild oder zeichnet eine Grafik
    const img = line.match(/^(?:>\s*)?(?:bild|image|grafik)\s*:\s*(.+)/i);
    if (img && cur) {
      cur.imageFile = strip(img[1]).replace(/[\\/]/g, ' ').replace(/\s+/g, ' ').slice(0, 60) || undefined;
      continue;
    }
    if (h2) {
      cur = { title: strip(h2[1]).replace(/^folie\s*\d+\s*[:–-]\s*/i, ''), bullets: [], lists: [] };
      out.sections.push(cur);
    } else if (h1) {
      if (!out.title) out.title = strip(h1[1]);
    } else {
      const b = line.replace(/^[-*•]\s+/, '');
      if (!cur) {
        cur = { title: 'Überblick', bullets: [], lists: [] };
        out.sections.push(cur);
      }
      cur.bullets.push(strip(b));
      cur.lists?.push(b !== line);
    }
  }
  if (!out.title) out.title = topic.charAt(0).toUpperCase() + topic.slice(1);
  // 0.38: höchstens 6 Zeilen je Folie (Rest fällt weg statt aus der Folie zu laufen)
  out.sections = out.sections
    .filter((s) => s.title || s.bullets.length)
    .slice(0, 20)
    .map((s) => ({ ...s, bullets: s.bullets.slice(0, 6), lists: s.lists?.slice(0, 6) }));
  // 0.38: feste Folienzahl – zu viele Abschnitte kürzen, aber Fazit und Quellen behalten
  if (out.sections.length > maxSections) {
    const isEnd = (s: { title: string }) => /^(quellen|literatur|fazit|zusammenfassung)/i.test(s.title);
    const end = out.sections.filter(isEnd).slice(-2);
    out.sections = [...out.sections.filter((s) => !isEnd(s)).slice(0, Math.max(0, maxSections - end.length)), ...end];
  }
  out.template = chooseTemplate(topic + ' ' + out.title);
  // 0.99: passende Grafik je Abschnitt (Bild-Stichwort der KI zählt mit)
  for (const s of out.sections) s.graphic = graphicForSection(`${s.title} ${s.imageFile ?? ''}`, s.bullets);
  return out;
}

/** Gliederung aus der Oberfläche streng prüfen (nur Texte, Längen begrenzt) */
export function cleanOutline(raw: unknown): Outline | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const str = (v: unknown, n: number) => (typeof v === 'string' ? v.slice(0, n) : '');
  if (!Array.isArray(r.sections)) return null;
  const sections = r.sections.slice(0, 20).map((s) => {
    const x = (s ?? {}) as Record<string, unknown>;
    const bullets = Array.isArray(x.bullets) ? x.bullets.slice(0, 6).map((b) => str(b, 300)) : [];
    const lists = Array.isArray(x.lists) ? x.lists.slice(0, 6).map((b) => b === true) : undefined;
    const graphic = GRAPHIC_KINDS.includes(x.graphic as GraphicKind) ? (x.graphic as GraphicKind) : graphicForSection(str(x.title, 150), bullets);
    const imageFile = str(x.imageFile, 60).replace(/[\\/]/g, ' ').replace(/\s+/g, ' ').trim() || undefined;
    return { title: str(x.title, 150), bullets, lists, notes: str(x.notes, 1500) || undefined, graphic, imageFile };
  });
  return { title: str(r.title, 150) || 'Jarvis', sections, template: r.template === 'business' ? 'business' : 'pflege', brand: r.brand === true };
}

/** Quellen-Zeilen → Name + Link (Zeilen ohne https-Link fallen weg – erfundene Bücher haben keinen) */
export function sourceCandidates(bullets: string[]): { name: string; url: string }[] {
  const out: { name: string; url: string }[] = [];
  for (const b of bullets) {
    const m = b.match(/https:\/\/[^\s)\]>"']+/);
    if (!m) continue;
    const url = m[0].replace(/[.,;:]+$/, '');
    const name = b.replace(m[0], '').replace(/[\s–—:-]+$/, '').replace(/^[\s–—:-]+/, '').trim() || new URL(url).hostname;
    if (!out.some((x) => x.url === url)) out.push({ name: name.slice(0, 120), url });
  }
  return out.slice(0, 5);
}
export const NO_SOURCES = 'Quellen bitte ergänzen';

/** 0.83: Name der Vorlage für die Vorschau */
export const templateLabel = (o: Outline) => (o.brand ? 'Mein Business-Design' : o.template === 'pflege' ? 'Pflege/Schule' : 'Business');

/** Gliederung als kurzer Text zum Bestätigen (im Chat) */
export function outlinePreview(o: Outline, kind: OfficeKind = 'pptx'): string {
  if (kind === 'xlsx') return `„${o.title}“ – Excel-Tabelle mit ${o.sections.length} Abschnitten. Soll ich die Tabelle so bauen? Sag „Ja“ oder klick auf „Erstellen“.`;
  if (kind === 'docx')
    return [
      `„${o.title}“ – Vorlage ${templateLabel(o)}, Deckblatt und ${o.sections.length} Abschnitte:`,
      ...o.sections.map((s, i) => `${i + 2}. ${s.title}${s.bullets.length ? ` (${s.bullets.length} ${s.bullets.length === 1 ? 'Punkt' : 'Punkte'})` : ''}`),
      ...(o.review ? [o.review.length ? `Zweite Prüfung: ${o.review.join('; ')}.` : 'Zweite Prüfung: alles in Ordnung.'] : []),
      'Soll ich das Dokument so schreiben? Sag „Ja“ oder klick auf „Erstellen“.',
      'Ändern geht auch: „Lösch Abschnitt 3“, „Abschnitt 4 soll heißen …“, „Füge einen Abschnitt über … hinzu“, „Ausführlicher“, „Kürzer“, „Neue Gliederung“ (Nummer 1 ist das Deckblatt).'
    ].join('\n');
  return [
    `„${o.title}“ – Vorlage ${templateLabel(o)}, ${o.sections.length + 1} Folien:`,
    ...o.sections.map((s, i) => `${i + 2}. ${s.title}${s.bullets.length ? ` (${s.bullets.length} ${s.bullets.length === 1 ? 'Punkt' : 'Punkte'})` : ''}`),
    ...(o.review ? [o.review.length ? `Zweite Prüfung: ${o.review.join('; ')}.` : 'Zweite Prüfung: alles in Ordnung.'] : []),
    'Soll ich die Folien so bauen? Sag „Ja“ oder klick auf „Erstellen“.',
    // 0.47: Änderungen per Sprache
    'Ändern geht auch: „Lösch Folie 3“, „Folie 4 soll heißen …“, „Füge eine Folie über … hinzu“, „Mehr Folien“, „Kürzer“, „Neue Gliederung“.'
  ].join('\n');
}

/** Sicherer Dateiname aus dem Titel */
export function officeFileName(title: string, kind: OfficeKind): string {
  const base =
    title
      .replace(/[<>:"/\\|?*\u0000-\u001F]/g, '')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 60) || 'Jarvis';
  return `${base}.${kind}`;
}
