// 0.99 (Phase 4): Microsoft-Edge-Online-Stimmen (sehr natürlich, kostenlos, braucht Internet).
// Reine Logik (testbar): Katalog + SSML bauen. Die eigentliche Verbindung macht der Hauptprozess (edgeTts.ts).
import type { Gender, VoiceInfo, VoiceLang } from './voices';

export interface EdgeVoice {
  /** Microsoft-Kurzname, z. B. „de-DE-ConradNeural“ */
  shortName: string;
  name: string;
  lang: VoiceLang;
  gender: Gender;
  note: string;
}

export const EDGE_VOICES: EdgeVoice[] = [
  // Deutsch – die wichtigsten zuerst
  { shortName: 'de-DE-ConradNeural', name: 'Conrad', lang: 'de', gender: 'm', note: 'ruhig, professionell' },
  { shortName: 'de-DE-KatjaNeural', name: 'Katja', lang: 'de', gender: 'w', note: 'freundlich, klar' },
  { shortName: 'de-DE-AmalaNeural', name: 'Amala', lang: 'de', gender: 'w', note: 'warm' },
  { shortName: 'de-DE-KillianNeural', name: 'Killian', lang: 'de', gender: 'm', note: 'jung, lebendig' },
  { shortName: 'de-DE-FlorianMultilingualNeural', name: 'Florian', lang: 'de', gender: 'm', note: 'mehrsprachig' },
  { shortName: 'de-DE-SeraphinaMultilingualNeural', name: 'Seraphina', lang: 'de', gender: 'w', note: 'mehrsprachig' },
  // Englisch
  { shortName: 'en-GB-RyanNeural', name: 'Ryan', lang: 'en', gender: 'm', note: 'britisch' },
  { shortName: 'en-GB-SoniaNeural', name: 'Sonia', lang: 'en', gender: 'w', note: 'britisch' },
  { shortName: 'en-US-AndrewNeural', name: 'Andrew', lang: 'en', gender: 'm', note: 'amerikanisch, warm' },
  // Russisch
  { shortName: 'ru-RU-DmitryNeural', name: 'Dmitry', lang: 'ru', gender: 'm', note: 'ruhig' },
  { shortName: 'ru-RU-SvetlanaNeural', name: 'Svetlana', lang: 'ru', gender: 'w', note: 'freundlich' },
  // Persisch (Tadschikisch hat keine Edge-Stimme → russische Stimme wie bisher)
  { shortName: 'fa-IR-FaridNeural', name: 'Farid', lang: 'fa', gender: 'm', note: 'persisch' },
  { shortName: 'fa-IR-DilaraNeural', name: 'Dilara', lang: 'fa', gender: 'w', note: 'persisch' }
];

/** Neue deutsche Standardstimme (online); offline springt Kerstin (Piper) ein */
export const EDGE_DE_DEFAULT = 'edge:de-DE-ConradNeural';

export const edgeVoiceId = (shortName: string) => `edge:${shortName}`;
export const isEdgeVoiceId = (id?: string) => !!id && id.startsWith('edge:');
export const edgeShortNameOf = (id: string) => (id.startsWith('edge:') ? id.slice(5) : id);
export const edgeVoiceByShortName = (shortName: string) => EDGE_VOICES.find((v) => v.shortName === shortName);

/** Alle Edge-Stimmen als VoiceInfo (immer „verfügbar“ – ohne Internet greift der Rückfall auf Piper) */
export function edgeVoiceInfos(): VoiceInfo[] {
  return EDGE_VOICES.map((v) => ({
    id: edgeVoiceId(v.shortName),
    engine: 'edge' as const,
    name: v.name,
    lang: v.lang,
    gender: v.gender,
    note: `${v.note}, online, sehr natürlich`,
    edgeVoice: v.shortName
  }));
}

/** XML-Sonderzeichen für SSML entschärfen */
export function escapeSsml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

/** Sprachkürzel aus dem Kurznamen („de-DE-ConradNeural“ → „de-DE“) */
export function edgeLangOf(shortName: string): string {
  const m = shortName.match(/^([a-z]{2}-[A-Z]{2})-/);
  return m ? m[1] : 'de-DE';
}

/**
 * SSML für den Edge-Dienst bauen. rate: Sprechtempo als Faktor (1 = normal, 0.9 = etwas langsamer).
 * Der Text wird entschärft – er kann das SSML nie zerbrechen.
 */
export function buildSsml(text: string, voiceShortName: string, rate?: number): string {
  const lang = edgeLangOf(voiceShortName);
  const pct = rate && Number.isFinite(rate) ? Math.round(Math.max(0.5, Math.min(2, rate)) * 100) : 100;
  const rateAttr = pct !== 100 ? ` rate="${pct}%"` : '';
  return (
    `<speak version="1.0" xmlns="http://www.w3.org/2001/10/synthesis" xmlns:mstts="https://www.w3.org/2001/mstts" xml:lang="${lang}">` +
    `<voice name="${escapeSsml(voiceShortName)}"><prosody pitch="+0Hz"${rateAttr}>${escapeSsml(text.trim())}</prosody></voice></speak>`
  );
}
