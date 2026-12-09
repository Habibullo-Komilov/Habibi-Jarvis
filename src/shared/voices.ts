// Phase V1 (26.11.2026): Stimmen frei wählen – unabhängig vom KI-Anbieter.
// Reine Logik (gut testbar): welche Stimmen gibt es, welche gilt für welche Sprache, was ist der Rückfall.
// Piper (offline), Windows-Stimmen und ab 0.55 Gemini-Studio-Stimmen (online, kostenloses Kontingent, mit Rückfall auf Piper).
// 0.99 (Phase 4): Microsoft-Edge-Online-Stimmen (sehr natürlich, kostenlos; offline springt Piper ein).
import { EDGE_DE_DEFAULT } from './edgeVoices';

export { EDGE_DE_DEFAULT };

export type VoiceLang = 'de' | 'en' | 'ru' | 'fa' | 'tg';
export const VOICE_LANGS: VoiceLang[] = ['de', 'en', 'ru', 'fa', 'tg'];
export const VOICE_LANG_LABEL: Record<VoiceLang, string> = {
  de: 'Deutsch',
  en: 'Englisch',
  ru: 'Russisch',
  fa: 'Persisch',
  tg: 'Tadschikisch'
};

export type VoiceEngine = 'piper' | 'windows' | 'gemini' | 'edge';
export type Gender = 'm' | 'w' | '?';

export interface VoiceInfo {
  /** „piper:de_DE-thorsten-high“ oder „windows:Microsoft Katja - German (Germany)“ */
  id: string;
  engine: VoiceEngine;
  /** kurzer Name für die Anzeige („Thorsten“, „Katja“) */
  name: string;
  lang: VoiceLang;
  gender: Gender;
  /** Zusatz („britisch“, „hohe Qualität“) */
  note?: string;
  /** Piper: Sprachkürzel für den Hilfsprozess · Windows: genauer Stimmname */
  /** 0.42: Piper-Stimm-Kennung („de_DE-kerstin-medium“) – Piper spricht damit genau diese Stimme */
  piperLang?: string;
  windowsName?: string;
  /** 0.55: Name der Gemini-Stimme („Charon“) – spricht alle Sprachen */
  geminiVoice?: string;
  /** 0.99: Microsoft-Kurzname der Edge-Stimme („de-DE-ConradNeural“) */
  edgeVoice?: string;
}

/** Rückfall: welche Art Stimme springt ein, wenn die gewählte nicht geht */
export type VoiceFallback = 'piper-windows' | 'windows-piper' | 'off';

export interface VoicePrefs {
  /** gewählte Stimme je Sprache ('' = automatisch nach Rückfall-Reihenfolge) */
  perLang: Partial<Record<VoiceLang, string>>;
  /** Standardstimme: für Begrüßung/Test und für ihre Sprache, wenn dort nichts gewählt ist */
  defaultVoice: string;
  fallback: VoiceFallback;
  /** 0.55: Ersatzstimme je Sprache (die bisherige Wahl), springt zuerst ein, wenn die gewählte nicht geht */
  backup?: Partial<Record<VoiceLang, string>>;
}

// ---------- Bekannte Stimmen (Geschlecht steht nicht in den Dateien → kleine Tabelle) ----------
const PIPER_KNOWN: Record<string, { name: string; gender: Gender; note?: string }> = {
  thorsten: { name: 'Thorsten', gender: 'm', note: 'natürlich' },
  thorsten_emotional: { name: 'Thorsten (emotional)', gender: 'm' },
  karlsson: { name: 'Karlsson', gender: 'm' },
  pavoque: { name: 'Pavoque', gender: 'm' },
  kerstin: { name: 'Kerstin', gender: 'w' },
  ramona: { name: 'Ramona', gender: 'w' },
  eva_k: { name: 'Eva', gender: 'w' },
  alan: { name: 'Alan', gender: 'm', note: 'britisch' },
  jenny_dioco: { name: 'Jenny', gender: 'w', note: 'britisch' },
  northern_english_male: { name: 'Northern English', gender: 'm', note: 'britisch, Nordengland' },
  cori: { name: 'Cori', gender: 'w', note: 'britisch' },
  alba: { name: 'Alba', gender: 'w', note: 'schottisch' },
  irina: { name: 'Irina', gender: 'w' },
  denis: { name: 'Denis', gender: 'm' },
  dmitri: { name: 'Dmitri', gender: 'm' },
  ruslan: { name: 'Ruslan', gender: 'm' },
  // 0.67: persische Stimme (offline)
  amir: { name: 'Amir', gender: 'm', note: 'persisch' }
};

/** Windows-Stimmen (Microsoft) – Vorname → Geschlecht */
const WINDOWS_GENDER: Record<string, Gender> = {
  hedda: 'w', katja: 'w', stefan: 'm', irina: 'w', pavel: 'm', zira: 'w', david: 'm', mark: 'm',
  hazel: 'w', george: 'm', susan: 'w', aria: 'w', guy: 'm', jenny: 'w', conrad: 'm', katja_neural: 'w', amala: 'w',
  dilara: 'w', farid: 'm', ekaterina: 'w', dmitry: 'm', svetlana: 'w'
};

const QUALITY: Record<string, string> = { high: 'hohe Qualität', medium: '', low: 'einfache Qualität', x_low: 'einfache Qualität' };

/** „de_DE-thorsten-high“ → Stimme (oder null, wenn das Format unbekannt ist) */
export function piperVoiceInfo(id: string): VoiceInfo | null {
  const m = id.match(/^([a-z]{2})_[A-Z]{2}-([a-z0-9_]+)-(x_low|low|medium|high)$/);
  if (!m) return null;
  const lang = m[1] as VoiceLang;
  if (!VOICE_LANGS.includes(lang)) return null;
  const known = PIPER_KNOWN[m[2]];
  const name = known?.name ?? m[2].replace(/_/g, ' ').replace(/^\w/, (c) => c.toUpperCase());
  const note = [known?.note, QUALITY[m[3]]].filter(Boolean).join(', ') || undefined;
  return {
    id: `piper:${id}`,
    engine: 'piper',
    name,
    lang,
    gender: known?.gender ?? '?',
    note,
    piperLang: id
  };
}

/** Windows-Stimme (aus speechSynthesis.getVoices) → Stimme (oder null, wenn die Sprache nicht unterstützt wird) */
export function windowsVoiceInfo(v: { name: string; lang: string }): VoiceInfo | null {
  const lang = v.lang.slice(0, 2).toLowerCase() as VoiceLang;
  if (!VOICE_LANGS.includes(lang)) return null;
  const first = v.name.replace(/^Microsoft\s+/i, '').split(/[\s-]/)[0] ?? v.name;
  const region = v.lang.length > 2 ? v.lang.slice(3).toUpperCase() : '';
  return {
    id: `windows:${v.name}`,
    engine: 'windows',
    name: first,
    lang,
    gender: WINDOWS_GENDER[first.toLowerCase()] ?? '?',
    note: lang === 'en' && region ? (region === 'GB' ? 'britisch' : region === 'US' ? 'amerikanisch' : region) : undefined,
    windowsName: v.name
  };
}

/** 0.55: Gemini-Stimmen für alle Sprachen (dieselbe Stimme spricht jede Sprache) */
export function geminiVoiceInfos(list: { name: string; desc: string; tone: 'm' | 'w' }[]): VoiceInfo[] {
  return VOICE_LANGS.flatMap((lang) =>
    list.map((g) => ({ id: `gemini:${g.name}`, engine: 'gemini' as const, name: g.name, lang, gender: g.tone, note: `${g.desc}, online`, geminiVoice: g.name }))
  );
}

export const genderIcon = (g: Gender) => (g === 'm' ? '♂' : g === 'w' ? '♀' : '·');
export const genderText = (g: Gender) => (g === 'm' ? 'männlich' : g === 'w' ? 'weiblich' : 'unbekannt');

/** App-Sprache („de-DE“, „tg-TJ“) → Stimmen-Sprache */
export function voiceLangOf(appLang: string): VoiceLang | null {
  const c = appLang.slice(0, 2).toLowerCase() as VoiceLang;
  return VOICE_LANGS.includes(c) ? c : null;
}

/**
 * Welche Stimmen kommen für eine Sprache in Frage – in dieser Reihenfolge:
 * 1. die für diese Sprache gewählte Stimme, 2. sonst die Standardstimme (wenn sie diese Sprache spricht),
 * 3. danach (wenn der Rückfall nicht aus ist) alle anderen verfügbaren Stimmen der Sprache: Piper/Windows je nach Einstellung.
 * Tadschikisch ohne eigene Stimme: russische Stimmen (wie bisher – sonst bliebe Jarvis stumm).
 * Leere Liste = keine Stimme für diese Sprache (dann bisheriges Verhalten: Windows wählt selbst).
 */
export function voiceCandidates(lang: VoiceLang, prefs: VoicePrefs, available: VoiceInfo[]): VoiceInfo[] {
  // 0.55: Gemini-Stimmen haben je Sprache denselben Namen → zuerst den Eintrag DIESER Sprache nehmen
  const byId = (id?: string) => (id ? (available.find((v) => v.id === id && v.lang === lang) ?? available.find((v) => v.id === id)) : undefined);
  let pool = available.filter((v) => v.lang === lang);
  if (!pool.length && lang === 'tg') pool = available.filter((v) => v.lang === 'ru');
  const out: VoiceInfo[] = [];
  const chosen = byId(prefs.perLang[lang]);
  const def = byId(prefs.defaultVoice);
  if (chosen && pool.includes(chosen)) out.push(chosen);
  else if (def && pool.includes(def)) out.push(def);
  const bk = byId(prefs.backup?.[lang]);
  if (bk && pool.includes(bk) && !out.includes(bk)) out.push(bk);
  if (prefs.fallback === 'off' && out.length) return out;
  // 0.99: Edge (online, sehr natürlich) kommt vor Piper bzw. nach Windows – gewählte Stimme und Ersatz bleiben immer vorn
  const order: VoiceEngine[] = prefs.fallback === 'windows-piper' ? ['windows', 'edge', 'piper'] : ['edge', 'piper', 'windows'];
  for (const eng of order) for (const v of pool) if (v.engine === eng && !out.includes(v)) out.push(v);
  return prefs.fallback === 'off' ? out.slice(0, 1) : out;
}

/** Bisherige Einstellungen → neue Stimmen-Einstellungen (einmalig; Thorsten und Alan bleiben, wie sie waren) */
export function migrateVoicePrefs(old: { ttsEngine: 'piper' | 'windows'; voiceName: string; speechLang: string }): VoicePrefs {
  const perLang: Partial<Record<VoiceLang, string>> = {};
  const lang = voiceLangOf(old.speechLang) ?? 'de';
  if (old.ttsEngine === 'piper') {
    perLang.de = 'piper:de_DE-thorsten-high';
    perLang.en = 'piper:en_GB-alan-medium';
  }
  // eine ausdrücklich gewählte Windows-Stimme gilt für ihre Sprache (bei Piper nur, wenn Piper diese Sprache nicht kann)
  if (old.voiceName && (old.ttsEngine === 'windows' || !perLang[lang])) perLang[lang] = `windows:${old.voiceName}`;
  return {
    perLang,
    defaultVoice: perLang.de ?? perLang[lang] ?? '',
    fallback: old.ttsEngine === 'windows' ? 'windows-piper' : 'piper-windows'
  };
}

/** Hörprobe je Sprache */
export const SAMPLE_TEXT: Record<VoiceLang, (name: string) => string> = {
  de: (n) => `Guten Abend, ${n}. Alle Systeme sind bereit. Womit kann ich dienen?`,
  en: () => 'Good evening, sir. All systems are online, and I am at your service.',
  ru: () => 'Здравствуйте! Я Джарвис, ваш личный помощник.',
  fa: () => 'سلام! من جارویس هستم، دستیار شخصی شما.',
  tg: () => 'Салом! Ман Ҷарвис, ёрдамчии шахсии шумо.'
};

// ---------- 0.95 (Phase 3A): neue deutsche Standardstimme Kerstin ----------

export const OLD_DE_DEFAULT = 'piper:de_DE-thorsten-high';
export const NEW_DE_DEFAULT = 'piper:de_DE-kerstin-medium';

/**
 * Einmalige Umstellung der deutschen Standardstimme auf Kerstin – aber NUR, wo noch der
 * alte Standard (Thorsten) steht. Eine eigene Wahl (z. B. Gemini, Ramona, Windows-Stimme)
 * wird nie überschrieben. Thorsten bleibt als Ersatzstimme (voiceBackup.de) erhalten,
 * damit der Rückfall weiter funktioniert. Reine Logik (testbar).
 */
export function applyKerstinDefault(s: {
  voicePerLang: Partial<Record<VoiceLang, string>>;
  voiceDefault: string;
  voiceBackup: Partial<Record<VoiceLang, string>>;
}): { voicePerLang: Partial<Record<VoiceLang, string>>; voiceDefault: string; voiceBackup: Partial<Record<VoiceLang, string>>; changed: boolean } {
  const voicePerLang = { ...s.voicePerLang };
  const voiceBackup = { ...s.voiceBackup };
  let voiceDefault = s.voiceDefault;
  let changed = false;
  if (voicePerLang.de === OLD_DE_DEFAULT) {
    voicePerLang.de = NEW_DE_DEFAULT;
    changed = true;
    if (!voiceBackup.de) voiceBackup.de = OLD_DE_DEFAULT;
  }
  if (voiceDefault === OLD_DE_DEFAULT) {
    voiceDefault = NEW_DE_DEFAULT;
    changed = true;
  }
  if (voiceBackup.de === OLD_DE_DEFAULT && voicePerLang.de !== NEW_DE_DEFAULT && voicePerLang.de !== OLD_DE_DEFAULT) {
    // Ersatz war Thorsten, Hauptstimme ist eine eigene Wahl → Ersatz auf Kerstin heben (Hauptwahl bleibt)
    voiceBackup.de = NEW_DE_DEFAULT;
    changed = true;
  }
  return { voicePerLang, voiceDefault, voiceBackup, changed };
}


// ---------- 0.99 (Phase 4): neue deutsche Standardstimme Conrad (Edge, online) ----------

/** Von der App gesetzte deutsche Standard-Stimmen (keine bewusste eigene Wahl) */
export const EDGE_MIGRATABLE_DE = [NEW_DE_DEFAULT, OLD_DE_DEFAULT, 'gemini:Charon'] as const;

/**
 * Einmalige Umstellung der deutschen Stimme auf Conrad (Edge, online) – aber NUR, wo noch ein
 * von der App gesetzter Standard steht: Kerstin, Thorsten oder Gemini „Charon“ (den hat eine
 * frühere Einmal-Migration für alle Sprachen gesetzt; Gemini ist kontingent-begrenzt).
 * Echte eigene Wahlen (Ramona, Windows-Stimmen, andere Gemini-Stimmen als Charon) werden nie
 * überschrieben. Andere Sprachen (en/ru/fa/tg = Charon) bleiben unverändert.
 * Offline-Ersatz: Kerstin (Piper) als voiceBackup.de, falls dort noch nichts steht –
 * ein bereits vorhandener Ersatz bleibt erhalten. Reine Logik (testbar).
 */
export function applyEdgeDefault(s: {
  voicePerLang: Partial<Record<VoiceLang, string>>;
  voiceDefault: string;
  voiceBackup: Partial<Record<VoiceLang, string>>;
}): { voicePerLang: Partial<Record<VoiceLang, string>>; voiceDefault: string; voiceBackup: Partial<Record<VoiceLang, string>>; changed: boolean } {
  const voicePerLang = { ...s.voicePerLang };
  const voiceBackup = { ...s.voiceBackup };
  let voiceDefault = s.voiceDefault;
  let changed = false;
  const migratable = (id?: string) => !!id && (EDGE_MIGRATABLE_DE as readonly string[]).includes(id);
  if (migratable(voicePerLang.de)) {
    voicePerLang.de = EDGE_DE_DEFAULT;
    changed = true;
    if (!voiceBackup.de) voiceBackup.de = NEW_DE_DEFAULT; // Kerstin spricht offline weiter
  }
  if (migratable(voiceDefault)) {
    voiceDefault = EDGE_DE_DEFAULT;
    changed = true;
    // Standard wechselt, aber für Deutsch ist nichts gewählt → Kerstin als Offline-Ersatz sichern
    if (!voicePerLang.de && !voiceBackup.de) voiceBackup.de = NEW_DE_DEFAULT;
  }
  return { voicePerLang, voiceDefault, voiceBackup, changed };
}
