// 0.36: PC-Befehle per Stimme. Herunterfahren/Neu starten/Abmelden/Sperren/Papierkorb leeren nur nach Bestätigung
// (Klick auf die Karte oder gesprochenes „Ja“ – nie per Geste). Lautstärke sofort (harmlos).
import type { GuardedAction } from './desktopConfig';
import { parsePcExtra, type PcExtraCommand } from './pcExtra';

export type PcCommand = { kind: 'guard'; action: GuardedAction } | { kind: 'media'; key: 'volup' | 'voldown' | 'mute' | 'play' | 'next' | 'prev'; times: number } | { kind: 'extra'; cmd: PcExtraCommand };

const norm = (t: string) =>
  t
    .toLowerCase()
    .replace(/^(hey\s+)?jarvis[,!.:]?\s*/, '')
    .replace(/[.!?,]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

export function parsePcCommand(text: string): PcCommand | null {
  const t = norm(text);
  if (!t || t.length > 170) return null;
  if (/^(wie|warum|was|kann man|kannst du mir erklären)\b/.test(t)) return null;
  const pc = '(?:den |die )?(?:pc|computer|rechner|laptop|windows|system)';
  if (new RegExp(`^(?:bitte )?(?:(?:fahr(?:e)?|fall) ${pc} (?:runter|herunter)|${pc} (?:herunterfahren|runterfahren|ausschalten|abschalten)|herunterfahren|runterfahren|schalt(?:e)? ${pc} aus)( bitte)?$`).test(t))
    return { kind: 'guard', action: 'shutdown' };
  if (new RegExp(`^(?:bitte )?(?:starte? ${pc} neu|${pc} neu starten|neu ?starten|neustart)( bitte)?$`).test(t)) return { kind: 'guard', action: 'restart' };
  if (new RegExp(`^(?:bitte )?(?:sperr(?:e)? ${pc}|${pc} sperren|bildschirm sperren|sperr(?:e)? den bildschirm|sperren)( bitte)?$`).test(t)) return { kind: 'guard', action: 'lock' };
  if (/^(?:bitte )?(?:meld(?:e)? mich ab|abmelden)( bitte)?$/.test(t)) return { kind: 'guard', action: 'logoff' };
  if (/^(?:bitte )?(?:leer(?:e)? den papierkorb|papierkorb leeren)( bitte)?$/.test(t)) return { kind: 'guard', action: 'emptyBin' };
  // Lautstärke des PCs (nicht Jarvis' Stimme – die heißt „Sprich lauter“)
  const vol = '(?:lautstärke|ton|pc|computer|laptop|musik|system)';
  if (new RegExp(`^(?:mach(?:e)? )?(?:die |den )?${vol} (?:viel )?lauter( machen)?$|^(?:dreh(?:e)? )?(?:die |den )?${vol} (?:auf|hoch)$`).test(t)) return { kind: 'media', key: 'volup', times: /viel/.test(t) ? 10 : 5 };
  if (new RegExp(`^(?:mach(?:e)? )?(?:die |den )?${vol} (?:viel )?leiser( machen)?$|^(?:dreh(?:e)? )?(?:die |den )?${vol} (?:runter|ab)$`).test(t)) return { kind: 'media', key: 'voldown', times: /viel/.test(t) ? 10 : 5 };
  // 0.74: „Mach lauter“ · „Mach mal etwas leiser“ (ohne „sprich“) = Lautstärke des PCs
  const soft = /^mach(?:e)?(?: mal| bitte| etwas| ein bisschen| bisschen| noch)* (viel )?(lauter|leiser)(?: bitte)?$/.exec(t);
  if (soft) return { kind: 'media', key: soft[2] === 'lauter' ? 'volup' : 'voldown', times: soft[1] ? 10 : 5 };
  if (/^(?:ton aus|stumm schalten|stummschalten|lautlos|ton an|ton wieder an)$/.test(t)) return { kind: 'media', key: 'mute', times: 1 };
  if (/^(?:musik |lied )?(?:pause|weiter abspielen|abspielen|play)$/.test(t)) return { kind: 'media', key: 'play', times: 1 };
  if (/^(?:nächstes lied|nächster titel|nächster song)$/.test(t)) return { kind: 'media', key: 'next', times: 1 };
  if (/^(?:vorheriges lied|letztes lied|vorheriger titel)$/.test(t)) return { kind: 'media', key: 'prev', times: 1 };
  // 0.95: erweiterter PC-Zugriff (Einstellungen, Modus, winget, Erstellen, Aufräumen) – immer über Freigabe-Karte
  const extra = parsePcExtra(text);
  if (extra) return { kind: 'extra', cmd: extra };
  return null;
}

/** „Nein“/„Abbrechen“ für eine offene Bestätigungskarte */
export function isVoiceCancel(t: string): boolean {
  return /^(nein|nee|abbrechen|stopp|stop|lieber nicht|doch nicht|nicht)[.!]*$/i.test(t.trim());
}
