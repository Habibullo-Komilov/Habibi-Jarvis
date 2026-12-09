// Profi-Umbau Teil 3: Jarvis ändert seine eigenen Einstellungen selbst, statt eine Anleitung zu geben.
// Reine Logik (gut testbar): Satz → was geändert wird + ein kurzer Antwortsatz. Ausgeführt wird in App.tsx.
// Nur harmlose, umkehrbare Einstellungen (Allow-Liste SELF_SETTINGS). Nie Schlüssel, Konten, Löschen, Kamera heimlich.
import type { Settings } from './types';
import { GEMINI_VOICES } from './geminiVoices';
import type { VoiceInfo, VoiceLang } from './voices';

/** Diese Einstellungen darf Jarvis per Sprache selbst ändern – sonst nichts. */
export const SELF_SETTINGS = [
  'speechRate',
  'piperLengthScale',
  'voiceVolume',
  'voicePerLang',
  'theme',
  'coreView',
  'viewMode',
  'userName',
  'provider',
  'providerAuto',
  'autoSpeak',
  'wakeWord',
  'cameraEnabled',
  'conversationMode',
  'butlerStyle',
  'talkStyle',
  'desktopAvatar'
] as const satisfies readonly (keyof Settings)[];
export type SelfSettingKey = (typeof SELF_SETTINGS)[number];

export type SelfCommand =
  | { kind: 'patch'; patch: Partial<Pick<Settings, SelfSettingKey>>; reply: string }
  /** nächste installierte Stimme der Sprache (Liste kennt nur die Oberfläche) */
  | { kind: 'voiceNext'; gender?: 'm' | 'w' }
  /** 0.55: Stimme mit Namen wählen („Nimm die Stimme Orus“, „Sprich als Kore“) */
  | { kind: 'voiceNamed'; name: string }
  /** Wohnort suchen und speichern (Wettersuche im Hauptprozess) */
  | { kind: 'place'; name: string }
  /** Tastenkürzel ändern (prüft der Hauptprozess) */
  | { kind: 'shortcut'; text: string };

const clamp = (n: number, lo: number, hi: number) => Math.round(Math.min(hi, Math.max(lo, n)) * 100) / 100;

const PROVIDERS: Record<string, Settings['provider']> = {
  groq: 'groq',
  gemini: 'gemini',
  openai: 'openai',
  chatgpt: 'openai',
  openrouter: 'openrouter'
};

/** „Jarvis, mach …“ → „mach …“; Satzzeichen am Ende weg, klein geschrieben */
function norm(text: string): string {
  return text
    .trim()
    .replace(/^(hey\s+)?jarvis[,!.:]?\s*/i, '')
    .replace(/[.!?…]+$/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Satz → Selbst-Befehl oder null (dann fragt Jarvis wie bisher die KI).
 * Nur kurze, eindeutige Befehle – lange Sätze und Fragen nach dem „Wie“ gehen an die KI.
 */
export function parseSelfCommand(text: string, s: Pick<Settings, 'speechRate' | 'piperLengthScale' | 'voiceVolume'>): SelfCommand | null {
  const raw = norm(text);
  if (!raw || raw.length > 80) return null;
  const t = raw.toLowerCase();
  // „Wie stelle ich … ein?“ ist eine Frage → trotzdem selbst erledigen wäre falsch geraten; KI antwortet.
  if (/^(wie|warum|wieso|was ist|kannst du mir erklären)\b/.test(t)) return null;

  // --- 0.65: Hologramm (Gesicht / eigene Rüstung) ---
  if (/^(?:zeig(?:e)?\s+(?:mir\s+)?(?:die\s+|deine\s+)?rüstung|rüstung(?:\s+an|s?-?hologramm)?|(?:wechsel|wechsle)\s+(?:zur|zu der)\s+rüstung|zieh\s+(?:die\s+|deine\s+)?rüstung\s+an)$/.test(t))
    return { kind: 'patch', patch: { desktopAvatar: 'ruestung', viewMode: 'desktop' }, reply: 'Rüstung aktiviert. Alle Systeme bereit.' };
  if (/^(?:zeig(?:e)?\s+(?:mir\s+)?(?:das\s+|dein\s+)?gesicht|gesicht(?:\s+an)?|rüstung\s+(?:aus|ablegen)|zieh\s+(?:die\s+)?rüstung\s+aus)$/.test(t))
    return { kind: 'patch', patch: { desktopAvatar: 'gesicht' }, reply: 'Rüstung abgelegt – hier bin ich wieder.' };
  // --- 0.65: Gesprächston ---
  if (/^(?:sprich|rede|sei|antworte)\s+(?:bitte\s+)?(?:etwas\s+|mal\s+)?(?:professioneller|professionell|sachlicher|seriöser|förmlicher)$|^(?:business|professioneller)[- ]?(?:ton|stil|modus)$/.test(t))
    return { kind: 'patch', patch: { talkStyle: 'professionell', butlerStyle: false }, reply: 'Verstanden. Ab jetzt spreche ich professionell und sachlich.' };
  if (/^(?:sprich|rede|sei|antworte)\s+(?:bitte\s+)?(?:etwas\s+|mal\s+)?(?:lockerer|locker|lustiger|entspannter|wie ein freund)$|^(?:lockerer|lockerer)[- ]?(?:ton|stil|modus)$/.test(t))
    return { kind: 'patch', patch: { talkStyle: 'locker', butlerStyle: false }, reply: 'Alles klar, ab jetzt ganz locker.' };
  if (/^(?:butler[- ]?(?:stil|ton|modus)|sprich\s+wie\s+ein\s+butler|sei\s+(?:mein\s+)?butler)$/.test(t))
    return { kind: 'patch', patch: { butlerStyle: true, talkStyle: 'normal' }, reply: 'Sehr wohl. Ab jetzt im Butler-Stil.' };
  if (/^(?:sprich|rede|sei)\s+(?:wieder\s+)?normal$|^normaler\s+(?:ton|stil)$|^ton\s+zurücksetzen$/.test(t))
    return { kind: 'patch', patch: { talkStyle: 'normal', butlerStyle: false }, reply: 'Gut, ich spreche wieder ganz normal.' };
  // --- Stimme ---
  // 0.55: „Nimm die Stimme Orus“ · „Stimme Kore“ · „Sprich als Charon“ · „Wechsle zu Sulafat“ (Name ohne „Stimme“ nur bei Gemini-Namen)
  const vn = t.match(/^(?:(?:bitte\s+)?(?:nimm|nehm|nehme|benutze?|verwende|wähle?|wechsle?|wechsel|sprich|rede)\s+(?:(?:mit|als|zu|zur)\s+)?)?(?:(?:die|der|deine)\s+)?(stimme\s+(?:von\s+)?)?([a-zäöüß]{3,20})(?:\s+stimme)?$/);
  if (vn && !/^(andere|neue|nächste|naechste|frauenstimme|männerstimme|wechseln|ändern|aendern|tauschen|testen|lauter|leiser|aus|an|ab)$/.test(vn[2])) {
    const named = GEMINI_VOICES.find((g) => g.name.toLowerCase() === vn[2]);
    if (named && raw.split(' ').length <= 6) return { kind: 'voiceNamed', name: named.name };
    if (vn[1]) return { kind: 'voiceNamed', name: vn[2][0].toUpperCase() + vn[2].slice(1) };
  }
  if (/\b(andere|neue|nächste|naechste|wechsle die|wechsel die|tausch die)\s+stimme\b|\bstimme\s+(wechseln|ändern|aendern|tauschen)\b/.test(t)) {
    const gender = /\b(frau|weiblich|frauenstimme)\b/.test(t) ? 'w' : /\b(mann|männlich|maennlich|männerstimme)\b/.test(t) ? 'm' : undefined;
    return { kind: 'voiceNext', gender };
  }
  if (/\b(frauenstimme|weibliche stimme)\b/.test(t)) return { kind: 'voiceNext', gender: 'w' };
  if (/\b(männerstimme|maennerstimme|männliche stimme|tiefere stimme|tiefer sprechen|sprich tiefer)\b/.test(t)) return { kind: 'voiceNext', gender: 'm' };

  if (/\b(sprich|rede|sprechen|reden)\b.*\b(schneller|zügiger)\b|^schneller( sprechen)?$/.test(t))
    return {
      kind: 'patch',
      patch: { speechRate: clamp(s.speechRate + 0.15, 0.6, 2), piperLengthScale: clamp(s.piperLengthScale - 0.1, 0.7, 1.6) },
      reply: 'Ich spreche jetzt schneller.'
    };
  if (/\b(sprich|rede|sprechen|reden)\b.*\b(langsamer|ruhiger)\b|^langsamer( sprechen)?$/.test(t))
    return {
      kind: 'patch',
      patch: { speechRate: clamp(s.speechRate - 0.15, 0.6, 2), piperLengthScale: clamp(s.piperLengthScale + 0.1, 0.7, 1.6) },
      reply: 'Ich spreche jetzt langsamer.'
    };
  if (/\b(sprich|rede|sei)\b.*\blauter\b|^lauter$/.test(t))
    return { kind: 'patch', patch: { voiceVolume: clamp(s.voiceVolume + 0.15, 0.1, 1) }, reply: 'Ich bin jetzt lauter.' };
  if (/\b(sprich|rede|sei)\b.*\bleiser\b|^leiser$/.test(t))
    return { kind: 'patch', patch: { voiceVolume: clamp(s.voiceVolume - 0.15, 0.1, 1) }, reply: 'Ich bin jetzt leiser.' };
  if (/\b(sprich nicht mehr|nicht mehr (vor)?lesen|nur noch (schreiben|text)|stumm|vorlesen aus)\b/.test(t))
    return { kind: 'patch', patch: { autoSpeak: false }, reply: 'In Ordnung, ich antworte nur noch schriftlich.' };
  if (/\b(sprich wieder|lies wieder vor|vorlesen an|antworte wieder mit stimme)\b/.test(t))
    return { kind: 'patch', patch: { autoSpeak: true }, reply: 'Gut, ich spreche wieder.' };

  // --- Aussehen ---
  // 0.90: Komplett-Designs – „Design Iron Man“ · „Iron-Man-Design“ · „Neon-Design“ · „Glas-Design“ · „Edles Design“ · „Design klassisch“
  // 0.91: „Dashboard“/„HUD“ = Iron-Man-Design mit Dashboard
  const look = t.match(/\b(?:design|aussehen|look|stil|skin)\b.*\b(iron ?-?man|neon|glas|glass|edel|klassisch|standard|normal|dashboard|hud)\b|\b(iron ?-?man|neon|glas|edle?s?|dashboard|hud)[- ]?(?:design|look|aussehen|stil|an)\b/);
  if (look) {
    const w = look[1] ?? look[2];
    const theme: Settings['theme'] = /iron|dashboard|hud/.test(w) ? 'ironman' : /neon/.test(w) ? 'neon' : /glas/.test(w) ? 'glass' : /edel|edle/.test(w) ? 'edel' : 'blue';
    const name = { ironman: 'Iron Man', neon: 'Neon', glass: 'Glas', edel: 'Edel', blue: 'Klassisch' }[theme as 'ironman'];
    // 0.91: Iron Man/Dashboard zeigt in der Mitte den echten Live-Globus
    return { kind: 'patch', patch: theme === 'ironman' ? { theme, coreView: 'globe', viewMode: 'hud' } : { theme }, reply: `Design „${name}“ ist an. Zurück geht es mit „Design klassisch“.` };
  }
  const color = t.match(/\b(farbe|farbschema|design|thema)\b.*\b(blau|cyan|türkis|grün|gruen|gold|golden|gelb)\b|\b(blau|cyan|türkis|grün|gruen|gold|golden)(e|es|en)?\s+(farbe|design|farbschema)\b/);
  if (color) {
    const w = color[2] ?? color[3];
    const theme: Settings['theme'] = /gr(ü|u)n/.test(w) ? 'green' : /gold|gelb/.test(w) ? 'gold' : 'blue';
    return { kind: 'patch', patch: { theme }, reply: theme === 'green' ? 'Ich bin jetzt grün.' : theme === 'gold' ? 'Ich bin jetzt gold.' : 'Ich bin jetzt cyan.' };
  }
  if (/\b(zeig|nimm|mach|wechsle zu|wechsel zu)\b.*\b(globus|weltkugel|erde)\b|^globus$/.test(t))
    return { kind: 'patch', patch: { coreView: 'globe', viewMode: 'hud' }, reply: 'In der Mitte ist jetzt der Globus.' };
  if (/\b(zeig|nimm|mach|wechsle zu|wechsel zu)\b.*\b(kern|hologramm|holo)\b|^(kern|hologramm)$/.test(t))
    return { kind: 'patch', patch: { coreView: 'core', viewMode: 'hud' }, reply: 'In der Mitte ist jetzt der Kern.' };

  // --- Name, Wohnort ---
  const name = raw.match(/^(?:nenn mich|nenne mich|sag zu mir|mein name ist)\s+([\p{L}][\p{L}\- ]{0,30})$/iu);
  if (name) {
    const n = name[1].trim().replace(/\s+/g, ' ');
    return { kind: 'patch', patch: { userName: n }, reply: `Gern, ${n}.` };
  }
  const place = raw.match(/^(?:mein wohnort ist|ich wohne (?:jetzt )?in|setz(?:e)? (?:meinen )?(?:wohnort|ort) (?:auf|nach))\s+([\p{L}][\p{L}\-. ]{1,40})$/iu);
  if (place) return { kind: 'place', name: place[1].trim() };

  // --- KI-Anbieter ---
  if (/\banbieter\b.*\bautomatisch\b|\bautomatisch(en)? anbieter\b|\bwähl den anbieter selbst\b/.test(t))
    return { kind: 'patch', patch: { providerAuto: true }, reply: 'Ich wähle den schnellsten Anbieter jetzt selbst.' };
  const prov = t.match(/^(?:nimm|benutze|benutz|verwende|nutze|nutz|wechsle zu|wechsel zu)\s+(groq|gemini|openai|chatgpt|openrouter)\b/);
  if (prov) {
    const p = PROVIDERS[prov[1]];
    return { kind: 'patch', patch: { provider: p, providerAuto: false }, reply: `Ich nutze jetzt ${prov[1] === 'chatgpt' ? 'OpenAI' : prov[1][0].toUpperCase() + prov[1].slice(1)}.` };
  }

  // --- Tastenkürzel ---
  const sc = raw.match(/^(?:tastenkürzel|tastenkuerzel|kürzel|kuerzel|shortcut)\s+(?:auf\s+|ist\s+|soll\s+)?(.{3,30})$/i);
  if (sc && /\+/.test(sc[1])) return { kind: 'shortcut', text: sc[1].replace(/\s+sein$/i, '').trim() };

  // --- Aufwecken, Gesprächsmodus, Kamera ---
  if (/\bhey jarvis\b.*\b(aus|ausschalten|abschalten)\b/.test(t)) return { kind: 'patch', patch: { wakeWord: false }, reply: '„Hey Jarvis“ ist aus.' };
  if (/\bhey jarvis\b.*\b(an|einschalten|anschalten)\b/.test(t)) return { kind: 'patch', patch: { wakeWord: true }, reply: '„Hey Jarvis“ ist an.' };
  if (/\bgesprächsmodus\b.*\b(aus|ausschalten)\b/.test(t)) return { kind: 'patch', patch: { conversationMode: false }, reply: 'Der Gesprächsmodus ist aus.' };
  if (/\bgesprächsmodus\b.*\b(an|ein|einschalten)\b/.test(t)) return { kind: 'patch', patch: { conversationMode: true }, reply: 'Der Gesprächsmodus ist an.' };
  // Kamera: nur die Erlaubnis. Eingeschaltet wird sie weiterhin erst per Klick auf 📷 (nie heimlich).
  if (/\bkamera\b.*\b(aus|ausschalten|verbieten|sperren)\b/.test(t)) return { kind: 'patch', patch: { cameraEnabled: false }, reply: 'Die Kamera ist gesperrt.' };
  if (/\bkamera\b.*\b(erlauben|freigeben|zulassen)\b/.test(t))
    return { kind: 'patch', patch: { cameraEnabled: true }, reply: 'Die Kamera ist erlaubt. Sie läuft nur, wenn du auf das Kamera-Symbol klickst.' };
  return null;
}

/** Nur erlaubte Felder durchlassen (Schutz, falls später jemand den Parser erweitert). */
export function safePatch(patch: Partial<Settings>): Partial<Settings> {
  const out: Partial<Settings> = {};
  for (const k of SELF_SETTINGS) if (k in patch) (out as Record<string, unknown>)[k] = patch[k];
  return out;
}

/**
 * „Andere Stimme“: nächste Stimme derselben Sprache (wahlweise nur Frau/Mann), reihum.
 * Piper-Stimmen zuerst (natürlicher). null = keine andere Stimme vorhanden.
 */
export function nextVoice(lang: VoiceLang, currentId: string, available: VoiceInfo[], gender?: 'm' | 'w'): VoiceInfo | null {
  const all = available
    .filter((v) => v.lang === lang && (!gender || v.gender === gender))
    .sort((a, b) => (a.engine === b.engine ? a.name.localeCompare(b.name) : a.engine === 'piper' ? -1 : 1));
  if (!all.length) return null;
  const i = all.findIndex((v) => v.id === currentId);
  const next = all[(i + 1) % all.length];
  return next.id === currentId ? null : next;
}
