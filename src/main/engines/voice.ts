// Voice Engine – Spracherkennung (whisper offline / Gemini online), Stimme (Piper), „Hey Jarvis“ (openWakeWord),
// Windows-Datenschutz für Mikrofon und Kamera.
import path from 'node:path';
import fs from 'node:fs';
import { redact } from '../../shared/redact';
import { GROQ_STT_MODEL, groqTranscribeDetailed, lastGroqRaw, type GroqSttError } from '../groqStt';
import { answerDigits, buildSttPrompts, isDoubtful, vocabFix, type Vocab } from '../../shared/sttVocab';
import { app, ipcMain, shell, systemPreferences } from 'electron';
import type { Settings } from '../../shared/types';
import { installedPiperVoices, PiperService, piperPaths } from '../piper';
import crypto from 'node:crypto';
import { catalogEntry, PIPER_CATALOG, sampleUrl, sizeText, voiceFileUrl, voiceJsonUrl } from '../../shared/piperCatalog';
import { WhisperStt } from '../whisper';
import { assessTranscript, countWords, type SttResult } from '../../shared/sttcheck';
import { chooseStt } from '../../shared/offlineBrain';
import { WakeWordService, wakePaths, wakeThreshold } from '../wakeword';
import { isDailyQuotaError } from '../quota';
import type { ProviderError } from '../providers/errors';
import { createReloadGuard } from '../logger';
import { errMsg, type MainCtx } from './context';

export interface VoiceHooks {
  /** „Hey Jarvis“ erkannt → Fenster zeigen */
  onWake: (score: number) => void;
}

let saveCount = 0;

export function createVoice(ctx: Pick<MainCtx, 'log' | 'store'>, hooks: VoiceHooks, restartDelayMs = 2000) {
  const log = (...a: unknown[]) => ctx.log(...a);
  const piper = new PiperService(piperPaths(), undefined, log);
  const whisper = new WhisperStt(undefined, log);
  const wake = new WakeWordService(wakePaths(), log);
  wake.onWake = (score) => {
    ctx.log('„Hey Jarvis“ erkannt', score);
    wake.reset();
    hooks.onWake(score);
  };

  /** Erkennung passend zur Einstellung starten/stoppen. */
  function applyWakeWord(s: Settings) {
    if (s.wakeWord && wake.available()) {
      if (!wake.running) wake.start(wakeThreshold(s.wakeSensitivity));
      else wake.setThreshold(wakeThreshold(s.wakeSensitivity));
    } else if (wake.running) wake.stop();
  }

  /** Die GEWÄHLTE deutsche Piper-Stimme schon im Hintergrund laden → der erste Satz kommt ohne Ladezeit (0.49: vorher immer Thorsten) */
  function preload(s: Settings) {
    if (s.ttsEngine === 'piper' && piper.status().available) {
      const chosen = (s.voicePerLang.de || s.voiceDefault || '').replace(/^piper:/, '');
      const ref = /^[a-z]{2}_[A-Z]{2}-/.test(chosen) ? chosen : 'de';
      piper.preload(ref).then(
        () => ctx.log(`Piper bereit (${ref === 'de' ? 'Thorsten' : ref} geladen)`),
        (e) => ctx.log('Piper-Vorladen fehlgeschlagen:', errMsg(e))
      );
    }
  }

  // ---------- Überwachung: abgestürzte Hilfsprogramme neu starten (höchstens 3× in 5 Minuten) ----------
  const mayRestartWake = createReloadGuard(3, 5 * 60_000);
  const mayRestartPiper = createReloadGuard(3, 5 * 60_000);
  let disposed = false;
  wake.onCrash = (why) => {
    if (disposed || !ctx.store.getSettings().wakeWord) return;
    if (!mayRestartWake()) return ctx.log('„Hey Jarvis“ stürzt wiederholt ab – kein weiterer Neustart', why);
    ctx.log('„Hey Jarvis“ unerwartet beendet – starte neu', why);
    setTimeout(() => !disposed && applyWakeWord(ctx.store.getSettings()), restartDelayMs);
  };
  piper.onCrash = (why) => {
    if (disposed) return;
    if (!mayRestartPiper()) return ctx.log('Piper-Stimme stürzt wiederholt ab – kein weiterer Neustart (Windows-Stimme als Ersatz)', why);
    ctx.log('Piper-Stimme unerwartet beendet – lade neu');
    setTimeout(() => !disposed && preload(ctx.store.getSettings()), restartDelayMs);
  };

  /** Nach dem Aufwachen: „Hey Jarvis“ wieder sicher einschalten, Stimme laden */
  function afterWake(s: Settings) {
    applyWakeWord(s);
    preload(s);
  }

  function dispose() {
    disposed = true;
    piper.dispose();
    wake.stop();
  }

  return { piper, whisper, wake, applyWakeWord, preload, afterWake, dispose };
}
export type Voice = ReturnType<typeof createVoice>;

export function registerVoiceIpc(ctx: MainCtx, voice: Voice, vocabOf: () => Vocab = () => ({ apps: [], names: [] })) {
  const { log, connectivity, registry, quota, wrap } = ctx;
  const { piper, whisper, wake } = voice;
  // 0.85 q2: Aufnahmen, die sich die Online-Erkennung unsicher war – für eine zweite Prüfung offline (max. 30 s, nur im Speicher)
  const seconds = new Map<string, { audio: Uint8Array; lang: string; at: number }>();
  const keepSecond = (audio: Uint8Array, lang: string) => {
    const now = Date.now();
    for (const [k, v] of seconds) if (now - v.at > 30_000) seconds.delete(k);
    while (seconds.size >= 4) seconds.delete(seconds.keys().next().value as string);
    const id = Math.random().toString(36).slice(2, 12);
    seconds.set(id, { audio, lang, at: now });
    return id;
  };

  ipcMain.handle('speech:transcribe', (_e, wav: ArrayBuffer, lang: string, opts?: { conversation?: boolean; lastLang?: string; autoLang?: boolean; answer?: boolean }) =>
    wrap(async (): Promise<SttResult> => {
      const s = ctx.store.getSettings();
      if (!(wav instanceof ArrayBuffer) || wav.byteLength < 1000) throw new Error('Die Aufnahme war zu kurz.');
      if (wav.byteLength > 20 * 1024 * 1024) throw new Error('Die Aufnahme ist zu lang (max. ca. 10 Minuten).');
      const audio = new Uint8Array(wav);
      // 0.37.1: Format jeder Live-Aufnahme protokollieren (WAV-Kopf) – Verdacht „Groq bekommt leere Aufnahmen“
      try {
        const v = new DataView(wav);
        const tag = (o: number) => String.fromCharCode(v.getUint8(o), v.getUint8(o + 1), v.getUint8(o + 2), v.getUint8(o + 3));
        const rate = v.getUint32(24, true);
        const bits = v.getUint16(34, true);
        const ch = v.getUint16(22, true);
        const dataBytes = v.getUint32(40, true);
        let peak = 0;
        for (let i = 44; i + 1 < wav.byteLength; i += 2) peak = Math.max(peak, Math.abs(v.getInt16(i, true)));
        log(`Aufnahme-Format: ${tag(0)}/${tag(8)} · ${rate} Hz · ${bits} Bit · ${ch} Kanal · Daten ${dataBytes} Bytes (Datei ${wav.byteLength}) · ${(dataBytes / (rate * ch * (bits / 8))).toFixed(2)} s · Spitze ${peak}/32767`);
        // nur für die Fehlersuche (Umgebungsvariable JARVIS_STT_SAVE=1): die letzten 2 Aufnahmen kurz lokal speichern
        if (process.env.JARVIS_STT_SAVE === '1') {
          const dir = path.join(app.getPath('userData'), 'stt-debug');
          fs.mkdirSync(dir, { recursive: true });
          saveCount = (saveCount % 2) + 1;
          fs.writeFileSync(path.join(dir, `aufnahme-${saveCount}.wav`), audio);
        }
      } catch {
        log('Aufnahme-Format: WAV-Kopf nicht lesbar');
      }
      const language = String(lang || 'de-DE');
      const conversation = !!opts?.conversation;
      // 0.57: Dolmetscher – Sprache immer automatisch erkennen (sonst wird Persisch als Deutsch „gehört“)
      const autoLang = s.sttAutoLang || opts?.autoLang === true;
      // Zwei Wege: whisper.cpp offline (kostenlos, ohne Internet) und Gemini online.
      // Der in den Einstellungen gewählte Weg kommt zuerst; klappt er nicht, nimmt Jarvis automatisch den anderen.
      const key = await ctx.secrets.get('gemini');
      const sttModel = s.models.gemini;
      // 0.85 q1: Wortliste (offene Programme, Jarvis-Wörter; Vornamen nur offline)
      const vocab = vocabOf();
      const prompts = buildSttPrompts(vocab);
      // Stufe 2: Sprache automatisch erkennen (Deutsch/Englisch/Russisch), damit whisper nicht ins Deutsche übersetzt
      const tryWhisper = async (): Promise<SttResult | null> => {
        if (s.offlineStt === false || !whisper.available()) return null;
        // Im Gespräch höchstens 25 s (normal 1–5 s): länger = fast immer Rauschen → wie Geräusch behandeln, nicht hängen
        let r: { text: string; lang: string; confidence: number };
        try {
          r = await whisper.transcribeDetailed(audio, language, {
            // Profi-Umbau 3b: fest die eingestellte Sprache, außer der Inhaber schaltet „automatisch erkennen“ ein
            auto: autoLang,
            timeoutMs: conversation ? 25_000 : 90_000,
            lastLang: typeof opts?.lastLang === 'string' ? opts.lastLang : undefined,
            prompt: prompts.whisper
          });
        } catch (e) {
          if (conversation && /zu lange/.test(errMsg(e))) {
            log('Spracherkennung verworfen (geraeusch): Zeitgrenze im Gespräch');
            return { text: '', lang: '', confidence: 0, verdict: 'geraeusch', engine: 'whisper' };
          }
          throw e;
        }
        // 0.85: Rückfrage offen → „9“ ist meist „Nein“, „2“ meist „zwei“
        const a = assessTranscript(opts?.answer ? answerDigits(r.text) : r.text, r.confidence, { conversation });
        if (a.verdict !== 'ok') log(`Spracherkennung verworfen (${a.verdict})${a.verdict === 'leer' ? '' : `: ${countWords(r.text)} Wörter`}`);
        const fixed = a.verdict === 'ok' ? vocabFix(a.text, vocab.apps) : a.text;
        if (fixed !== a.text) log('Spracherkennung: Programmname nach Wortliste korrigiert');
        return { text: fixed, lang: r.lang, confidence: r.confidence, verdict: a.verdict, engine: 'whisper', doubt: isDoubtful({ engine: 'whisper', confidence: r.confidence }) };
      };
      const tryGemini = async (): Promise<SttResult | null> => {
        if (!key || s.aiMode === 'offline' || quota.isExhausted(`stt:${sttModel}`)) return null;
        if (!(await connectivity.isOnline(true))) return null;
        try {
          const text = await registry.gemini.transcribe!(key, sttModel, audio, language);
          const a = assessTranscript(text, -1, { conversation });
          return { text: a.text, lang: '', confidence: -1, verdict: a.verdict, engine: 'gemini' };
        } catch (e) {
          const pe = e as ProviderError;
          if (pe?.status === 429 && isDailyQuotaError(`${errMsg(e)} ${pe?.detail ?? ''}`)) quota.markExhausted(`stt:${sttModel}`);
          throw e;
        }
      };
      // Profi-Umbau 3b: Groq Whisper online – nur mit Schalter (Aufnahme geht an Groq), offline bleibt Rückfall
      const tryGroq = async (): Promise<SttResult | null> => {
        if (!s.sttGroq || s.aiMode === 'offline' || quota.isExhausted(`stt:${GROQ_STT_MODEL}`)) return null;
        const gkey = await ctx.secrets.get('groq');
        if (!gkey || !(await connectivity.isOnline(true))) return null;
        try {
          const t0 = Date.now();
          const g = await groqTranscribeDetailed(gkey, audio, autoLang ? '' : language, conversation ? 10_000 : 20_000, fetch, /^de/i.test(language) ? prompts.groq : undefined);
          const text = g.text;
          // 0.37.1: Schreibt Groq bei Deutsch nordische Buchstaben, war es Akzent → Offline-Erkennung ist dann genauer (gemessen 95 %)
          if (!autoLang && /^de/i.test(language) && /[íúáóýðþæøå]/i.test(lastGroqRaw) && whisper.available()) {
            log('Groq-Ergebnis nicht deutsch geschrieben – nehme Offline-Erkennung');
            return null;
          }
          const doubt = isDoubtful({ engine: 'groq', confidence: -1, avgLogprob: g.avgLogprob, noSpeech: g.noSpeech });
          log(
            `Spracherkennung über Groq: ${Date.now() - t0} ms · Rohtext „${redact(lastGroqRaw).replace(/\s+/g, ' ').slice(0, 160)}“ · nach Filtern ${text.length} Zeichen` +
              (g.avgLogprob !== undefined ? ` · logprob ${g.avgLogprob.toFixed(2)} · keine Sprache ${(g.noSpeech ?? 0).toFixed(2)}${doubt ? ' · UNSICHER' : ''}` : '')
          );
          const a = assessTranscript(opts?.answer ? answerDigits(text) : text, -1, { conversation });
          const fixed = a.verdict === 'ok' ? vocabFix(a.text, vocab.apps) : a.text;
          // unsicher + Offline-Erkennung vorhanden → die Oberfläche kann bei Befehlen eine zweite Meinung holen
          const secondId = doubt && a.verdict === 'ok' && s.offlineStt !== false && whisper.available() && audio.byteLength <= 16000 * 2 * 12 + 44 ? keepSecond(audio, language) : undefined;
          return { text: fixed, lang: '', confidence: -1, verdict: a.verdict, engine: 'groq', doubt, ...(secondId ? { secondId } : {}) };
        } catch (e) {
          if ((e as GroqSttError)?.status === 429) quota.markExhausted(`stt:${GROQ_STT_MODEL}`);
          throw e;
        }
      };
      // Stufe 2: Tadschikisch/Persisch kann das kleine whisper-Modell kaum (gemessen) → online zuerst Gemini, sonst whisper
      const base = s.sttEngine === 'gemini' || /^(tg|fa)/i.test(language) ? [tryGemini, tryWhisper] : [tryWhisper, tryGemini];
      // 1.1.0 (Phase 6): STT-Standard lokal (whisper.cpp), Groq nur Rückfall – außer der Inhaber wählt Groq zuerst.
      const groqKeyPresent = !!(await ctx.secrets.get('groq').catch(() => ''));
      const sttChoice = chooseStt(whisper.available(), groqKeyPresent, s.sttPreferLocal !== false);
      const order = !s.sttGroq ? base : sttChoice.source === 'whisper-lokal' ? [...base, tryGroq] : [tryGroq, ...base];
      const errors: string[] = [];
      for (const engine of order) {
        try {
          const text = await engine();
          if (text !== null) return text;
        } catch (e) {
          errors.push(errMsg(e));
          log(engine === tryGroq ? 'Groq-Spracherkennung fehlgeschlagen – nehme anderen Weg:' : engine === tryWhisper ? 'whisper fehlgeschlagen:' : 'Gemini-Spracherkennung fehlgeschlagen – nehme anderen Weg:', errMsg(e));
        }
      }
      if (errors.length) throw new Error(`Spracherkennung fehlgeschlagen: ${errors[errors.length - 1]}`);
      if (!whisper.available()) {
        if (!key) throw new Error('Spracheingabe nicht möglich: Es fehlt die Offline-Spracherkennung (whisper.cpp) und ein Gemini-Schlüssel (⚙ Einstellungen → API-Schlüssel).');
        throw new Error('Keine Internetverbindung und keine Offline-Spracherkennung (whisper.cpp) installiert – bitte tippen.');
      }
      throw new Error('Spracherkennung nicht verfügbar.');
    })
  );

  // 0.85 q2: zweite Meinung der Offline-Erkennung für eine unsicher erkannte Aufnahme (nur auf Nachfrage der Oberfläche)
  ipcMain.handle('speech:second', (_e, id: unknown) =>
    wrap(async () => {
      const item = typeof id === 'string' ? seconds.get(id) : undefined;
      if (!item) return null;
      seconds.delete(id as string);
      const vocab = vocabOf();
      const t0 = Date.now();
      const r = await whisper.transcribeDetailed(item.audio, item.lang, { timeoutMs: 15_000, prompt: buildSttPrompts(vocab).whisper });
      const a = assessTranscript(r.text, r.confidence, {});
      log(`Zweite Erkennung (whisper) in ${Date.now() - t0} ms · Sicherheit ${Math.round(r.confidence * 100)} %`);
      return a.verdict === 'ok' ? { text: vocabFix(a.text, vocab.apps), confidence: r.confidence } : { text: '', confidence: r.confidence };
    })
  );

  // 0.37: Protokoll pro Äußerung (kein Ton, Text geschwärzt) – damit Probleme mit dem echten Mikrofon sichtbar werden
  ipcMain.on('stt:log', (_e, e: unknown) => {
    if (!e || typeof e !== 'object') return;
    const o = e as Record<string, unknown>;
    const num = (v: unknown, d = 0) => (typeof v === 'number' && Number.isFinite(v) ? Math.round(v * 1000) / 1000 : d);
    const str = (v: unknown, n: number) => (typeof v === 'string' ? redact(v).replace(/\s+/g, ' ').slice(0, n) : '');
    log(
      `Äußerung: Gerät „${str(o.device, 60)}“ · ${num(o.durationMs)} ms (Vorlauf ${num(o.prerollMs)} ms) · Pegel Ø ${num(o.rms)} Spitze ${num(o.peak)} · ` +
        `Erkennung ${str(o.engine, 10) || '?'} · Text „${str(o.text, 160)}“ · ${str(o.result, 80)}`
    );
  });
  ipcMain.handle('wake:status', () => ({ available: wake.available(), running: wake.running }));
  // 0.85 q3: „Hey Jarvis“ einmessen – höchsten Wert der nächsten ms messen (löst währenddessen nicht aus)
  ipcMain.handle('wake:measure', (_e, msRaw: unknown) =>
    wrap(async () => {
      if (!wake.running) throw new Error('Schalte zuerst „Hey Jarvis“ ein – dann kann ich messen.');
      const ms = Math.max(1000, Math.min(8000, Math.round(Number(msRaw) || 3000)));
      const v = await wake.measure(ms);
      log(`„Hey Jarvis“ einmessen: ${ms} ms → ${v === null ? 'keine Messung' : Math.round(v * 100) + ' %'}`);
      return v;
    })
  );
  ipcMain.on('wake:audio', (_e, pcm: unknown) => {
    if (pcm instanceof ArrayBuffer && pcm.byteLength <= 8192) wake.feed(new Uint8Array(pcm));
  });

  ipcMain.handle('piper:status', () => piper.status());
  ipcMain.handle('stt:status', () => whisper.status());
  ipcMain.handle('piper:synth', (_e, text: unknown, lang: unknown, lengthScale: unknown) =>
    wrap(async () => {
      if (typeof text !== 'string' || typeof lang !== 'string' || lang.length > 60) throw new Error('Ungültige Eingabe.');
      const scale = Math.max(0.8, Math.min(1.6, Number(lengthScale) || 1.15));
      const wav = await piper.synth(text, lang, scale);
      // als eigenständiger ArrayBuffer an die Oberfläche
      return wav.buffer.slice(wav.byteOffset, wav.byteOffset + wav.byteLength);
    })
  );
  ipcMain.handle('piper:cancel', () => piper.cancelAll());
  // 0.42: weitere echte Stimmen – Katalog, Hörprobe (vor dem Download), Download nur nach Klick+Bestätigung
  ipcMain.handle('piper:catalog', () => {
    const inst = installedPiperVoices(piperPaths());
    return PIPER_CATALOG.map((v) => ({ id: v.id, bytes: v.bytes, installed: inst.includes(v.id) }));
  });
  const sampleCache = new Map<string, ArrayBuffer>();
  ipcMain.handle('piper:sample', (_e, id: unknown) =>
    wrap(async () => {
      const v = typeof id === 'string' ? catalogEntry(id) : null;
      if (!v) throw new Error('Unbekannte Stimme.');
      const cached = sampleCache.get(v.id);
      if (cached) return cached.slice(0);
      const res = await fetch(sampleUrl(v), { signal: AbortSignal.timeout(15_000) });
      if (!res.ok) throw new Error(`Hörprobe nicht erreichbar (HTTP ${res.status}).`);
      const buf = await res.arrayBuffer();
      if (buf.byteLength > 3_000_000) throw new Error('Hörprobe zu groß.');
      sampleCache.set(v.id, buf);
      log(`Stimmen: Hörprobe ${v.id}`);
      return buf.slice(0);
    })
  );
  let downloading = false;
  ipcMain.handle('piper:download', (e, id: unknown) =>
    wrap(async () => {
      const v = typeof id === 'string' ? catalogEntry(id) : null;
      if (!v) throw new Error('Unbekannte Stimme.');
      if (downloading) throw new Error('Es wird schon eine Stimme geladen.');
      const dir = piper.voicesDir;
      if (installedPiperVoices(piperPaths()).includes(v.id)) return { id: v.id, already: true };
      if (process.env.JARVIS_SMOKE === '1') {
        log(`Stimmen: Download ${v.id} im Test nur protokolliert`);
        return { id: v.id, already: false, test: true };
      }
      const free = await fs.promises.statfs(dir).then((s) => s.bavail * s.bsize).catch(() => Infinity);
      if (free < v.bytes + 1_000_000_000) throw new Error('Zu wenig freier Speicher (mindestens 1 GB Reserve nötig).');
      downloading = true;
      const tmpOnnx = path.join(dir, v.id + '.onnx.part');
      const tmpJson = path.join(dir, v.id + '.onnx.json.part');
      try {
        log(`Stimmen: Download ${v.id} (${sizeText(v.bytes)}) gestartet`);
        const fetchTo = async (url: string, file: string, md5: string, total: number) => {
          const res = await fetch(url, { signal: AbortSignal.timeout(15 * 60_000) });
          if (!res.ok || !res.body) throw new Error(`Download fehlgeschlagen (HTTP ${res.status}).`);
          const hash = crypto.createHash('md5');
          const out = fs.createWriteStream(file);
          let got = 0;
          let lastPct = -1;
          const reader = res.body.getReader();
          for (;;) {
            const { done, value } = await reader.read();
            if (done) break;
            got += value.byteLength;
            if (got > total * 1.05 + 100_000) throw new Error('Datei größer als erwartet – abgebrochen.');
            hash.update(value);
            if (!out.write(value)) await new Promise((r) => out.once('drain', r));
            const pct = Math.floor((got / total) * 100);
            if (pct !== lastPct && total > 1_000_000) {
              lastPct = pct;
              e.sender.send('piper:progress', { id: v.id, pct });
            }
          }
          await new Promise<void>((r, j) => out.end((err?: Error | null) => (err ? j(err) : r())));
          if (hash.digest('hex') !== md5) throw new Error('Prüfsumme stimmt nicht – Datei verworfen.');
        };
        await fetchTo(voiceJsonUrl(v), tmpJson, v.jsonMd5, 50_000);
        await fetchTo(voiceFileUrl(v), tmpOnnx, v.md5, v.bytes);
        fs.renameSync(tmpJson, path.join(dir, v.id + '.onnx.json'));
        fs.renameSync(tmpOnnx, path.join(dir, v.id + '.onnx'));
        log(`Stimmen: ${v.id} installiert (Prüfsumme ok)`);
        return { id: v.id, already: false };
      } finally {
        downloading = false;
        for (const f of [tmpOnnx, tmpJson]) fs.promises.rm(f, { force: true }).catch(() => undefined);
      }
    })
  );

  // ---------- Windows-Datenschutz: Mikrofon / Kamera ----------
  ipcMain.handle('media:access', () => {
    const st = (k: 'microphone' | 'camera') => {
      try {
        return systemPreferences.getMediaAccessStatus(k);
      } catch {
        return 'unknown';
      }
    };
    return { microphone: st('microphone'), camera: st('camera') };
  });
  ipcMain.handle('media:openSettings', (_e, kind: unknown) => {
    // nur diese drei festen Adressen – nichts anderes wird geöffnet
    const url = kind === 'camera' ? 'ms-settings:privacy-webcam' : kind === 'sound' ? 'ms-settings:sound' : 'ms-settings:privacy-microphone';
    log('Windows-Einstellung geöffnet:', url);
    return shell.openExternal(url);
  });
}
