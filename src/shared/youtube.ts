// 0.68: YouTube – eigener Kanal (Zahlen) und Video hochladen. Reine Logik (testbar).
// Regeln: Hochladen NUR nach Klick + zweiter Bestätigung. Standard-Sichtbarkeit „privat“ (YouTube würde ohne Angabe „öffentlich“ nehmen).
// „Für Kinder gemacht“ erklärt der Inhaber selbst (Pflichtangabe bei YouTube) – Jarvis rät nicht.

export type YtPrivacy = 'private' | 'unlisted' | 'public';

export const YT_PRIVACY: { value: YtPrivacy; label: string; hint: string }[] = [
  { value: 'private', label: 'Privat', hint: 'Nur du siehst es (empfohlen – später in YouTube Studio freischalten)' },
  { value: 'unlisted', label: 'Nicht gelistet', hint: 'Nur wer den Link hat' },
  { value: 'public', label: 'Öffentlich', hint: 'Alle können es finden' }
];

export const YT_SCOPES = ['https://www.googleapis.com/auth/youtube.upload', 'https://www.googleapis.com/auth/youtube.readonly'];

/** Hat die Google-Anmeldung die YouTube-Rechte? (null = unbekannt, z. B. alte Anmeldung ohne gespeicherte Rechte) */
export function hasYouTubeScope(scope: string | undefined): boolean | null {
  if (!scope) return null;
  const s = scope.split(/\s+/);
  return YT_SCOPES.every((x) => s.includes(x));
}

export interface YtUpload {
  title: string;
  description: string;
  privacy: YtPrivacy;
  madeForKids: boolean;
}

const utf8Len = (s: string) => new TextEncoder().encode(s).length;

/** Prüft die Angaben wie YouTube (Titel 1–100 Zeichen, Beschreibung ≤ 5000 Bytes, keine spitzen Klammern) */
export function checkUpload(u: Partial<YtUpload>): string | null {
  const title = (u.title ?? '').trim();
  if (!title) return 'Bitte einen Titel eingeben.';
  if ([...title].length > 100) return 'Der Titel darf höchstens 100 Zeichen haben.';
  if (/[<>]/.test(title) || /[<>]/.test(u.description ?? '')) return 'Spitze Klammern < > erlaubt YouTube nicht.';
  if (utf8Len(u.description ?? '') > 5000) return 'Die Beschreibung ist zu lang (höchstens 5000 Zeichen).';
  if (!YT_PRIVACY.some((p) => p.value === u.privacy)) return 'Bitte die Sichtbarkeit wählen.';
  if (typeof u.madeForKids !== 'boolean') return 'Bitte angeben, ob das Video für Kinder gemacht ist.';
  return null;
}

/** Metadaten für videos.insert (part=snippet,status) – Sichtbarkeit immer ausdrücklich gesetzt */
export function uploadMeta(u: YtUpload) {
  return {
    snippet: { title: u.title.trim(), description: (u.description ?? '').trim(), categoryId: '22' },
    status: { privacyStatus: u.privacy, selfDeclaredMadeForKids: u.madeForKids }
  };
}

/** Dateiname → Titelvorschlag („Urlaub_2026-gekuerzt.mp4“ → „Urlaub 2026 gekuerzt“) */
export function titleFromFile(name: string): string {
  return name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').replace(/[<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, 100);
}

/** 12345 → „12.345“ */
export const num = (n: number) => Math.round(n).toLocaleString('de-DE');

export interface YtChannel {
  title: string;
  subscribers: number | null;
  views: number;
  videos: number;
}
export interface YtVideo {
  id: string;
  title: string;
  published: number;
  views: number;
  likes: number;
  privacy: string;
}

export function mapChannel(c: any): YtChannel {
  const st = c?.statistics ?? {};
  return {
    title: String(c?.snippet?.title ?? 'Dein Kanal'),
    subscribers: st.hiddenSubscriberCount ? null : Number(st.subscriberCount ?? 0),
    views: Number(st.viewCount ?? 0),
    videos: Number(st.videoCount ?? 0)
  };
}

export function mapVideo(v: any): YtVideo {
  return {
    id: String(v?.id ?? ''),
    title: String(v?.snippet?.title ?? ''),
    published: Date.parse(v?.snippet?.publishedAt ?? '') || 0,
    views: Number(v?.statistics?.viewCount ?? 0),
    likes: Number(v?.statistics?.likeCount ?? 0),
    privacy: String(v?.status?.privacyStatus ?? '')
  };
}

/** Kurzer Satz zum Vorlesen (keine Links, keine Listen) */
export function channelSay(c: YtChannel, latest?: YtVideo): string {
  const subs = c.subscribers === null ? '' : `${num(c.subscribers)} Abonnenten, `;
  const last = latest ? ` Dein neuestes Video hat ${num(latest.views)} Aufrufe.` : '';
  return `${c.title}: ${subs}${num(c.views)} Aufrufe insgesamt bei ${num(c.videos)} Videos.${last}`;
}

/** „Mein YouTube-Kanal“ · „Wie läuft mein YouTube?“ · „Lade das Video auf YouTube hoch“ · „YouTube hochladen“ */
export function parseYouTubeCommand(text: string): { mode: 'stats' | 'upload' } | null {
  const t = text
    .trim()
    .replace(/^(?:hey\s+)?(?:jarvis|jarwis|javis)[,.!:]?\s*/i, '')
    .replace(/[.!?]+$/, '')
    .toLowerCase();
  if (!/you\s?tube/.test(t)) return null;
  if (/\b(lösch|entfern)/.test(t)) return null;
  if (/(hochlad|lad\w*\s.*\bhoch\b|hoch\s*laden|upload|veröffentlich|stell\w*\s.*\bauf\b|posten?)/.test(t)) return { mode: 'upload' };
  if (/(kanal|statistik|zahlen|aufrufe|abonnenten|abos?\b|wie\s+läuft|wie\s+laufen|meine\s+videos|studio)/.test(t)) return { mode: 'stats' };
  return null;
}
