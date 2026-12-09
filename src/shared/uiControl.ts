// 0.80 (Fahrplan o): Programme bedienen über die Windows-Bedienhilfe (UI Automation, in Windows eingebaut – kein Download).
// „Klick in Word auf Speichern“ → Jarvis sucht den Knopf, zeigt ihn und klickt erst nach „Ja“ oder Mausklick.
// Nur freigegebene Programme (Liste unten). Nie: Löschen, Senden, Bezahlen, Installieren, Herunterfahren, Passwörter,
// Bestätigungsknöpfe wie „Ja“/„OK“/„Zulassen“, Anmelde- oder Bank-Fenster. Reine Logik (testbar).

export interface UiItem {
  /** Laufzeit-Kennung der Bedienhilfe („42.1234.5“) */
  id: string;
  name: string;
  type: string;
  on: boolean;
}

export interface UiApp {
  label: string;
  /** Prozessnamen (klein, ohne .exe) */
  procs: string[];
  /** nur Fenster dieser Fensterklasse (Explorer: Ordnerfenster statt Taskleiste) */
  windowClass?: string;
}

export const APPS: Record<string, UiApp> = {
  word: { label: 'Word', procs: ['winword'] },
  excel: { label: 'Excel', procs: ['excel'] },
  powerpoint: { label: 'PowerPoint', procs: ['powerpnt'] },
  editor: { label: 'Editor', procs: ['notepad'] },
  notepad: { label: 'Editor', procs: ['notepad'] },
  texteditor: { label: 'Editor', procs: ['notepad'] },
  explorer: { label: 'Explorer', procs: ['explorer'], windowClass: 'CabinetWClass' },
  'datei-explorer': { label: 'Explorer', procs: ['explorer'], windowClass: 'CabinetWClass' },
  dateiexplorer: { label: 'Explorer', procs: ['explorer'], windowClass: 'CabinetWClass' },
  chrome: { label: 'Chrome', procs: ['chrome'] },
  edge: { label: 'Edge', procs: ['msedge'] },
  firefox: { label: 'Firefox', procs: ['firefox'] },
  paint: { label: 'Paint', procs: ['mspaint'] },
  outlook: { label: 'Outlook', procs: ['olk', 'outlook'] },
  teams: { label: 'Teams', procs: ['ms-teams', 'teams'] },
  spotify: { label: 'Spotify', procs: ['spotify'] },
  vlc: { label: 'VLC', procs: ['vlc'] }
};

export function uiApp(word: string): UiApp | null {
  const k = word
    .toLowerCase()
    .replace(/^(?:microsoft|ms)\s+/, '')
    .replace(/\s+/g, '-')
    .trim();
  return APPS[k] ?? APPS[k.replace(/-/g, '')] ?? null;
}

export type UiCommand = { kind: 'click'; app: UiApp; target: string } | { kind: 'list'; app: UiApp };

const APP_WORD = '((?:datei-?)?explorer|[a-zäöü][a-zäöü-]{1,15})';
const ART = '(?:der |dem |den |die |das )?';
const WHAT = '(?:knopf |button |schaltfläche |menü |menüpunkt |reiter |registerkarte |eintrag |ordner |punkt )?';

/** „Klick in Word auf Speichern“ · „Drück im Editor auf Datei“ · „Klick auf Einfügen in Word“ · „Öffne im Explorer den Ordner Downloads“ · „Was kann ich in Word klicken?“ */
export function parseUiCommand(text: string): UiCommand | null {
  const t = text
    .replace(/^(?:(?:hey|hallo|ok)\s+)?jarvis[,.!:]?\s*/i, '')
    .replace(/[„“”"»«]/g, '')
    .replace(/[?.!]+$/, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (t.length > 120) return null;
  const clean = (s: string) => s.replace(/^(?:knopf|button|menü|reiter|ordner)\s+/i, '').trim();
  const mk = (appWord: string, target?: string): UiCommand | null => {
    const app = uiApp(appWord);
    if (!app) return null;
    if (target === undefined) return { kind: 'list', app };
    const tg = clean(target);
    return tg.length >= 2 && tg.length <= 60 ? { kind: 'click', app, target: tg } : null;
  };
  let m = t.match(new RegExp(`^(?:klick(?:e)?|drück(?:e)?|drueck(?:e)?|tipp(?:e)?)\\s+(?:mal\\s+)?(?:in|im|bei)\\s+${ART}${APP_WORD}\\s+auf\\s+${ART}${WHAT}(.+)$`, 'i'));
  if (m) return mk(m[1], m[2]);
  m = t.match(new RegExp(`^(?:klick(?:e)?|drück(?:e)?|drueck(?:e)?)\\s+(?:mal\\s+)?auf\\s+${ART}${WHAT}(.+?)\\s+(?:in|im|bei)\\s+${ART}${APP_WORD}$`, 'i'));
  if (m) return mk(m[2], m[1]);
  m = t.match(new RegExp(`^(?:öffne|oeffne|zeig(?:e)?)\\s+(?:mir\\s+)?(?:in|im)\\s+${ART}${APP_WORD}\\s+(?:den ordner|das menü|den reiter|die registerkarte|den eintrag)\\s+(.+)$`, 'i'));
  if (m) return mk(m[1], m[2]);
  m = t.match(new RegExp(`^(?:was kann ich|welche knöpfe (?:gibt es|hat es|sind))\\s+(?:in|im|bei)\\s+${ART}${APP_WORD}(?:\\s+(?:klicken|drücken|bedienen))?$`, 'i'));
  if (m) return mk(m[1]);
  m = t.match(new RegExp(`^zeig(?:e)?(?: mir)? (?:die |alle )?(?:knöpfe|schaltflächen|menüs) (?:in|im|von|bei) ${ART}${APP_WORD}$`, 'i'));
  if (m) return mk(m[1]);
  return null;
}

/** Knopf-Text vergleichbar machen: „&Speichern (Strg+S)…“ → „speichern“ */
export function normLabel(s: string): string {
  return s
    .toLowerCase()
    .replace(/&/g, '')
    .replace(/\s*\((?:strg|ctrl|alt|umschalt|shift|f\d)[^)]*\)/gi, '')
    .replace(/(?:\.{3}|…)$/, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Klickbare Dinge, die Jarvis NIE selbst auslöst (der Inhaber klickt sie selbst) */
const BLOCKED =
  /(?:^|[\s(/-])(?:lösch|loesch|entfern|delete|remove|papierkorb|send|absend|abschick|verschick|schick|bezahl|zahlung|zahlungspflichtig|kauf|bestell|checkout|install|uninstall|deinstall|herunterfahr|neu ?start|restart|shut ?down|abmeld|sign ?out|log ?out|formatier|zurücksetz|reset|nicht speichern|verwerf|discard|überschreib|alle ersetzen|zulassen|erlaub|allow|akzeptier|accept|zustimm|bestätig|confirm|passwort|password|kennwort|veröffentlich|publish|teilen|share|hochlad|upload|kündig|abonnier|subscribe|weiterleit|forward|mit .*teilen)/i;
const CONFIRM_ONLY = /^(?:ja|ok|okay|yes|weiter|fertig|übernehmen|anwenden|apply|sicher)$/i;

/** Warum Jarvis diesen Knopf nicht klicken darf – oder null, wenn erlaubt */
export function uiBlockReason(item: Pick<UiItem, 'name' | 'on'>): string | null {
  const n = normLabel(item.name);
  if (!item.on) return 'Der Knopf ist gerade ausgegraut.';
  if (CONFIRM_ONLY.test(n)) return 'Bestätigungsknöpfe wie „Ja“ oder „OK“ drückst du bitte selbst.';
  if (BLOCKED.test(n)) return 'Löschen, Senden, Bezahlen, Installieren, Teilen, Abmelden oder Freigaben klicke ich nie selbst – das machst du.';
  return null;
}

/** Fenster, in denen Jarvis gar nichts klickt (Anmeldung, Bank, Bezahlen) */
export function uiWindowBlocked(title: string): boolean {
  return /(bank|sparkasse|volksbank|paypal|klarna|checkout|kasse|zahlung|bezahl|anmelden|anmeldung|login|log in|sign in|passwort|password|kennwort|windows-sicherheit|benutzerkontensteuerung)/i.test(title);
}

/** Besten passenden Knopf finden (genau → beginnt mit → enthält); bei Gleichstand der erste */
export function matchUiItem(items: UiItem[], target: string): { item: UiItem; alternatives: number } | null {
  const t = normLabel(target);
  if (!t) return null;
  let best: UiItem | null = null;
  let bestScore = 0;
  let ties = 0;
  for (const it of items) {
    const n = normLabel(it.name);
    if (!n) continue;
    let s = n === t ? 100 : n.startsWith(t + ' ') || n.startsWith(t + '.') ? 80 : n.includes(t) ? 60 : t.includes(n) && n.length >= 4 ? 40 : 0;
    if (!s) continue;
    if (it.on) s += 5;
    if (/^(Button|MenuItem|SplitButton|TabItem|TreeItem)$/.test(it.type)) s += 3;
    if (s > bestScore) {
      best = it;
      bestScore = s;
      ties = 0;
    } else if (s === bestScore) ties++;
  }
  return best ? { item: best, alternatives: ties } : null;
}

const TYPE_DE: Record<string, string> = {
  Button: 'Knopf',
  SplitButton: 'Knopf',
  MenuItem: 'Menüpunkt',
  TabItem: 'Reiter',
  Hyperlink: 'Link',
  ListItem: 'Eintrag',
  TreeItem: 'Ordner/Eintrag',
  CheckBox: 'Häkchen',
  RadioButton: 'Auswahl'
};
export const uiTypeLabel = (type: string) => TYPE_DE[type] ?? 'Element';

/** Kurze Liste zum Anzeigen (ohne Doppelte, erlaubte zuerst) */
export function uiOverview(items: UiItem[], max = 40): { name: string; type: string; blocked: boolean }[] {
  const seen = new Set<string>();
  const out: { name: string; type: string; blocked: boolean }[] = [];
  for (const it of items) {
    const n = it.name.replace(/\s+/g, ' ').trim();
    const k = normLabel(n);
    if (!k || seen.has(k) || n.length > 60) continue;
    seen.add(k);
    out.push({ name: n, type: uiTypeLabel(it.type), blocked: uiBlockReason(it) !== null });
  }
  return out.sort((a, b) => Number(a.blocked) - Number(b.blocked)).slice(0, max);
}

/** Name zum Vorlesen/Anzeigen ohne Tastenkürzel: „Fett (STRG+B)“ → „Fett“ */
export const uiSpokenName = (name: string) => name.replace(/&/g, '').replace(/\s*\((?:strg|ctrl|alt|umschalt|shift|f\d)[^)]*\)/gi, '').trim();
