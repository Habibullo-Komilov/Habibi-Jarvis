// V1: Welche Stimmen gibt es auf diesem Laptop – und funktionieren sie wirklich?
// Piper: nur installierte Stimmen des Hilfsprozesses. Windows: nur, was Windows im Programm meldet.
// Prüfung: Piper erzeugt einen kurzen Testsatz (nichts wird abgespielt); Windows spricht einen Testsatz mit Lautstärke 0.
import { geminiVoiceInfos, piperVoiceInfo, windowsVoiceInfo, type VoiceInfo } from '../../shared/voices';
import { GEMINI_VOICES } from '../../shared/geminiVoices';
import { edgeVoiceInfos } from '../../shared/edgeVoices';

/** Windows-Stimmen laden (kommen in Chromium verzögert) */
export function windowsVoices(timeoutMs = 3000): Promise<SpeechSynthesisVoice[]> {
  return new Promise((resolve) => {
    const now = speechSynthesis.getVoices();
    if (now.length) return resolve(now);
    const t = setTimeout(() => resolve(speechSynthesis.getVoices()), timeoutMs);
    speechSynthesis.addEventListener(
      'voiceschanged',
      () => {
        clearTimeout(t);
        resolve(speechSynthesis.getVoices());
      },
      { once: true }
    );
  });
}

/** Alle Stimmen (noch ungeprüft): Piper zuerst, dann Windows */
export async function loadVoiceCatalog(): Promise<VoiceInfo[]> {
  const out: VoiceInfo[] = [];
  try {
    const ps = await window.jarvis.piperStatus();
    if (ps.available) for (const v of ps.voices) if (v.installed) {
      const info = piperVoiceInfo(v.id);
      if (info) out.push(info);
    }
  } catch {
    /* Piper nicht da → nur Windows */
  }
  for (const v of await windowsVoices()) {
    const info = windowsVoiceInfo(v);
    if (info) out.push(info);
  }
  // 0.99: Microsoft-Edge-Online-Stimmen (sehr natürlich, kostenlos) – immer verfügbar; ohne Internet greift der Rückfall
  out.push(...edgeVoiceInfos());
  // 0.55: Gemini-Studio-Stimmen (online) – für jede Sprache
  out.push(...geminiVoiceInfos(GEMINI_VOICES));
  return out;
}

export interface VoiceCheck {
  ok: boolean;
  /** Zeit bis die Stimme bereit war */
  ms: number;
  error?: string;
}

/** Eine Stimme wirklich ausprobieren (hörbar wird dabei nichts) */
export async function verifyVoice(v: VoiceInfo, timeoutMs = 8000): Promise<VoiceCheck> {
  const t0 = performance.now();
  // 0.55: Gemini-Stimmen nicht einzeln abfragen (Google erlaubt nur wenige Anfragen pro Minute) – Rückfall greift beim Sprechen
  if (v.engine === 'gemini') return { ok: true, ms: 0 };
  // 0.99: Edge-Stimmen nicht einzeln abfragen (13 Online-Anfragen wären unnötig) – ohne Internet spricht sofort Piper
  if (v.engine === 'edge') return { ok: true, ms: 0 };
  if (v.engine === 'piper') {
    if (!v.piperLang) return { ok: false, ms: 0, error: 'Diese Piper-Sprache wird noch nicht unterstützt.' };
    const r = await window.jarvis.piperSynth(v.lang === 'en' ? 'Test.' : 'Test.', v.piperLang, 1);
    const ok = !!(r.ok && r.value && r.value.byteLength > 44);
    return { ok, ms: Math.round(performance.now() - t0), error: ok ? undefined : r.error ?? 'Piper hat keinen Ton erzeugt.' };
  }
  const voice = (await windowsVoices()).find((x) => x.name === v.windowsName);
  if (!voice) return { ok: false, ms: 0, error: 'Windows meldet diese Stimme nicht mehr.' };
  return new Promise((resolve) => {
    let done = false;
    const finish = (ok: boolean, error?: string) => {
      if (done) return;
      done = true;
      resolve({ ok, ms: Math.round(performance.now() - t0), error });
    };
    const u = new SpeechSynthesisUtterance('Test');
    u.voice = voice;
    u.lang = voice.lang;
    u.volume = 0; // nicht hörbar
    u.onstart = () => finish(true);
    u.onend = () => finish(true);
    u.onerror = (e) => finish(false, `Windows-Stimme meldet einen Fehler (${e.error}).`);
    setTimeout(() => finish(false, 'Windows-Stimme hat nicht reagiert.'), timeoutMs);
    speechSynthesis.speak(u);
  });
}

