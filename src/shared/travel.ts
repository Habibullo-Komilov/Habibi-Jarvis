// 0.39: Wege und Fahrten – reine Logik (ohne Electron, gut testbar).
// Google Maps wird über die offiziellen „Maps URLs“ geöffnet: kein Schlüssel, 0 €.
// Abfahrtszeiten zeigt Google Maps bei „transit“ selbst. Jarvis erfindet keine Fahrpläne.
import { parseReminderCommand, type ReminderDraft } from './reminderParse';

export type TravelMode = 'transit' | 'bicycling' | 'walking' | 'driving';

export type TravelCommand =
  | { kind: 'place'; query: string }
  | { kind: 'route'; dest: string; origin: 'here' | 'home' | string; mode: TravelMode }
  | { kind: 'bahn' }
  | { kind: 'trip'; dest: string; line: string | null; draft: ReminderDraft | null; departure: string | null }
  | { kind: 'setHome'; address: string };

export const MODE_LABEL: Record<TravelMode, string> = {
  transit: 'mit Bus und Bahn',
  bicycling: 'mit dem Fahrrad',
  walking: 'zu Fuß',
  driving: 'mit dem Auto'
};

const STREET = /\b\d+\s?[a-z]?\b.*|\b(stra(ß|ss)e|str\.?|weg|platz|allee|ring|gasse|damm|ufer)\b/i;

function clean(text: string): string {
  return text
    .trim()
    // 0.41.1: auch verhörtes „Herr Jarvis“, „Ha, Jarvis“ (gemessen 28.11.)
    .replace(/^(hey|hallo|ok(ay)?|herr|he|ha|hej)?[,.!]?\s*(jarvis|jarwis|javis)[,!.:]?\s*/i, '')
    .replace(/^(bitte|kannst du( mir)?|könntest du( mir)?)\s+/i, '')
    .replace(/[?!.]+$/, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Verkehrsmittel aus dem Satz – ohne Angabe Bus und Bahn */
export function detectMode(t: string): TravelMode {
  const s = t.toLowerCase();
  if (/\b(fahrrad|rad|e-?bike|radweg)\b/.test(s)) return 'bicycling';
  // \b kennt kein „ß“ → Wortgrenze selbst prüfen
  if (/(^|\s)(zu fuß|zu fuss|laufen|gehen|fußweg|fussweg|spazier\S*)(?=\s|$|[,.])/.test(s)) return 'walking';
  if (/\b(auto|wagen|pkw)\b/.test(s)) return 'driving';
  return 'transit';
}

/** Zielort aus „… nach Hannover mit dem Fahrrad“ – endet vor Zeit-, Verkehrsmittel- oder Startangaben */
function cutPlace(s: string): string {
  return s
    // Wortgrenze selbst prüfen (\b kennt kein „ß“/„ü“)
    .split(/\s+(?:mit|per|zu fuß|zu fuss|von|ab|um|morgen|heute|übermorgen|am|gegen|wann|über|und)(?=\s|$|[,.!?])/i)[0]
    .replace(/^(der|die|das|den|dem)\s+/i, '')
    .trim();
}

function capitalize(s: string): string {
  return s.replace(/(^|[\s-])(\p{Ll})/gu, (_m, a: string, b: string) => a + b.toUpperCase());
}

/** Linie wie „S5“, „RE 7“, „ICE 578“, „Bus 20“ */
function findLine(t: string): string | null {
  const m = t.match(/\b(s|re|rb|ice|ic|ec|bus|linie|tram|u)[\s-]?(\d{1,4})\b/i);
  if (!m) return null;
  const k = m[1].toLowerCase();
  const pre = k === 'bus' ? 'Bus ' : k === 'linie' ? 'Linie ' : k === 'tram' ? 'Tram ' : m[1].toUpperCase();
  return `${pre}${m[2]}`;
}

export function parseTravelCommand(text: string, now = new Date(), ctx: { lastDest?: string } = {}): TravelCommand | null {
  const t = clean(text);
  const low = t.toLowerCase();
  if (low.length > 160) return null;

  // Heimadresse: „Meine Adresse ist Bahnhofstraße 5, Beispielstadt“ / „Ich wohne in der Bahnhofstraße 5 in Beispielstadt“
  const home = t.match(/^(?:meine (?:heim|wohn)?adresse ist|ich wohne (?:in der |in |am |an der )?)\s*(.{3,120})$/i);
  if (home && STREET.test(home[1])) return { kind: 'setHome', address: home[1].trim() };

  // Bahn-Seite öffnen
  if (/^(öffne|starte|zeig)\s+(mir\s+)?(die\s+)?(bahn\.de|db navigator|deutsche bahn|bahn-?seite)$/.test(low)) return { kind: 'bahn' };
  if (/^(öffne|starte|zeig)\s+(mir\s+)?google\s+maps$/.test(low)) return { kind: 'place', query: '' };

  // 0.41.1: Folgesätze mit Bezug aufs letzte Ziel (gemessen 28.11.: „Wie komme ich jetzt da hin, zu Fuß?“, „Zeig es mir“)
  const toThere = /^(wie (komme|kommen|komm|gehe|fahre|laufe) (ich|wir|man)|wie geht('s| es)|zeig (mir )?den weg|bring mich|navigier\w*|und)\b.*\b(da ?hin|dort ?hin|hin)\b/;
  if (toThere.test(low) && !/\bnach\s+\S|\bzu(m|r)\s+\S/.test(low)) {
    return { kind: 'route', dest: ctx.lastDest ?? '', origin: 'here', mode: detectMode(low) };
  }
  if (/^(zeig( e)?s? (es |das |ihn |sie )?(mir|mal)( mal)?|zeig mir das|zeig's mir|und wo ist das)$/.test(low) && ctx.lastDest) return { kind: 'place', query: ctx.lastDest };
  // „Von Morgensternstraße 15 nach Leipziger Straße 26 (zu Fuß)“
  const vonNach = t.match(/^von\s+(.{2,80}?)\s+nach\s+(.{2,80})$/i);
  if (vonNach) {
    const dest = cutPlace(vonNach[2]);
    const from = vonNach[1].trim();
    if (dest.length >= 2) {
      const origin = /^(hier|meinem standort|meiner position)$/i.test(from) ? 'here' : /^(zu ?hause|daheim)$/i.test(from) ? 'home' : from;
      return { kind: 'route', dest, origin, mode: detectMode(low) };
    }
  }

  // Fahrt merken: „Ich fahre morgen um 8 mit der S5 nach Hannover“ · „Ich nehme heute um 17 Uhr den RE 7 nach Hamburg“
  if (/^ich (fahre|nehme|muss|will)\b/.test(low) && /\bnach\s+\S/.test(low) && !/^ich (muss|will) (wissen|gucken|schauen)/.test(low)) {
    const destRaw = low.match(/\bnach\s+(.+)$/)?.[1] ?? '';
    const dest = capitalize(cutPlace(destRaw));
    if (dest.length >= 2) {
      const line = findLine(t);
      const timeText = low
        .replace(/^ich (fahre|nehme|muss|will)\s*/, '')
        .replace(/\bnach\s+\S+(\s+\S+)?/, ' ')
        .replace(/\b(mit|den|der|die|dem|zug|bus|bahn|s-bahn|fahren|los)\b/g, ' ')
        .replace(/\b(s|re|rb|ice|ic|ec|bus|linie|tram|u)[\s-]?\d{1,4}\b/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
      const what = `Fahrt${line ? ` mit ${line}` : ''} nach ${dest}`;
      const dep = timeText ? parseReminderCommand(`erinnere mich ${timeText} an ${what}`, now) : null;
      if (!dep) return { kind: 'trip', dest, line, draft: null, departure: null };
      // Erinnerung 30 Minuten vor Abfahrt (frühestens in 1 Minute)
      const depAt = new Date(dep.wann);
      const remAt = new Date(Math.max(depAt.getTime() - 30 * 60_000, now.getTime() + 60_000));
      const pad = (n: number) => String(n).padStart(2, '0');
      const wann = `${remAt.getFullYear()}-${pad(remAt.getMonth() + 1)}-${pad(remAt.getDate())}T${pad(remAt.getHours())}:${pad(remAt.getMinutes())}`;
      const hhmm = `${pad(depAt.getHours())}:${pad(depAt.getMinutes())}`;
      return {
        kind: 'trip',
        dest,
        line,
        departure: dep.wann,
        draft: { text: `${what}, Abfahrt ${hhmm}. Sag „Wie komme ich nach ${dest}“, dann zeige ich die aktuelle Verbindung.`, wann }
      };
    }
  }

  // Weg: „Wie komme ich nach Hannover“, „Route zum Bahnhof Beispielstadt mit dem Fahrrad“, „Wann fährt der nächste Zug nach Hamburg“
  const routeStart =
    /^(wie komm(e|t|en) (ich|man|wir)|wie fahr(e|t|en) (ich|man|wir)|route|weg|navigier\w*|navigation|zeig (mir )?den weg|bring mich|fahrplan|(zug|bahn|bus)verbindung(en)?|verbindung(en)?|wann fährt|wann fahren|welcher bus fährt|welche bahn fährt|nächste[rn]? (zug|bus|bahn|verbindung))\b/;
  if (routeStart.test(low)) {
    const target = low.match(/\bnach\s+(.+)$/)?.[1] ?? low.match(/\b(?:zum|zur|bis|zu(?! fu(?:ß|ss)\b))\s+(.+)$/)?.[1];
    if (target) {
      const dest = capitalize(cutPlace(target));
      if (dest.length >= 2) {
        const fromM = low.match(/\bvon\s+(.+?)(?=\s+(?:nach|zum|zur|zu|bis|mit|per)\b|$)/);
        let origin: 'here' | 'home' | string = 'here';
        if (fromM) {
          const f = fromM[1].trim();
          if (/^(zu ?hause|zuhause|daheim|meiner wohnung|mir zu ?hause)$/.test(f)) origin = 'home';
          else if (!/^(hier|meinem standort|meiner position)$/.test(f)) origin = capitalize(f);
        }
        return { kind: 'route', dest, origin, mode: detectMode(low) };
      }
    }
  }

  // Ort zeigen: „Wo ist der Bahnhof Beispielstadt“, „Zeig mir die Bahnhofstraße 5 in Beispielstadt auf der Karte“, „Such Rathaus Beispielstadt in Google Maps“
  const wo = t.match(/^(?:wo (?:ist|liegt|befindet sich))\s+(.{2,120})$/i);
  if (wo && !/\b(mein|meine|meinen|die liste|der akku|das fenster)\b/i.test(wo[1])) return { kind: 'place', query: wo[1].replace(/^(der|die|das)\s+/i, '').trim() };
  const map = t.match(/^(?:zeig(?:e)?(?: mir)?|such(?:e)?|finde?|öffne)\s+(.{2,120}?)\s+(?:auf|in|bei|mit)\s+(?:der\s+)?(?:karte|google maps|maps)$/i);
  if (map) return { kind: 'place', query: map[1].replace(/^(der|die|das|den)\s+/i, '').trim() };
  const addr = t.match(/^(?:zeig(?:e)?(?: mir)?|such(?:e)?|finde?)\s+(?:die adresse\s+)?(.{4,120})$/i);
  if (addr && /\d/.test(addr[1]) && STREET.test(addr[1]) && /(stra(ß|ss)e|str\.?|weg|platz|allee|ring|gasse|damm|ufer)\b/i.test(addr[1])) {
    return { kind: 'place', query: addr[1].replace(/^(der|die|das|den)\s+/i, '').trim() };
  }
  return null;
}

/** Offizielle Google-Maps-Adressen (Maps URLs, api=1) */
export function mapsSearchUrl(query: string): string {
  return query ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}` : 'https://www.google.com/maps';
}
export function mapsRouteUrl(dest: string, mode: TravelMode, origin?: string): string {
  const o = origin ? `&origin=${encodeURIComponent(origin)}` : '';
  return `https://www.google.com/maps/dir/?api=1${o}&destination=${encodeURIComponent(dest)}&travelmode=${mode}`;
}
export const BAHN_URL = 'https://www.bahn.de/';

/** Nur diese Adressen darf der Wege-Befehl öffnen */
export function isTravelUrl(url: string): boolean {
  if (url === BAHN_URL || url === 'https://www.google.com/maps') return true;
  return /^https:\/\/www\.google\.com\/maps\/(search|dir)\/\?api=1&[^\s#]*$/.test(url);
}

/** Fragen zu Fahrplan, Mitnahme und Barrierefreiheit → Websuche mit offizieller Quelle */
export const TRAVEL_INFO =
  /\b(barrierefrei\w*|rollstuhl\w*|rollator\w*|aufzug|aufzüge|stufenlos|fahrrad\w* mit\w*|(e-?scooter|scooter|roller|kinderwagen|hund) mit\w*|mitnahme|fahrplan|abfahrt\w*|verspätung\w*|fällt .*aus|ausfall|zugausfall|streik|gleis|baustelle|ersatzverkehr|schienenersatz\w*)\b/i;

/** 0.40: Karte im Jarvis-Fenster: „Zeig die Karte“ · „Karte aus“ · „Karte groß“ · „Karte klein“ */
export type MapCommand = 'show' | 'close' | 'big' | 'small';
export function parseMapCommand(text: string): MapCommand | null {
  const t = clean(text).toLowerCase();
  if (/^((zeig|öffne)( mir)? (die |eine )?karte|karte (an|zeigen|öffnen|bitte)|wo bin ich auf der karte)$/.test(t)) return 'show';
  if (/^(karte (aus|schließen|weg|zu|ausblenden)|schließ(e)? die karte|keine karte( mehr)?)$/.test(t)) return 'close';
  if (/^(karte (groß|größer|vergrößern|vollbild)|große karte|mach die karte (groß|größer))$/.test(t)) return 'big';
  if (/^(karte (klein|kleiner|verkleinern)|kleine karte|mach die karte (klein|kleiner))$/.test(t)) return 'small';
  return null;
}
