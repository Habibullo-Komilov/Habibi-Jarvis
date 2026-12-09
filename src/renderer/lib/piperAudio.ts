// Verbindet die Sprachausgabe mit der Piper-Stimme im Hauptprozess und spielt die WAV-Daten über Web Audio ab.
// 0.99: Auch die Edge-Online-Stimmen (MP3 aus dem Hauptprozess) laufen hier – play() kann WAV und MP3 (decodeAudioData).
import type { PiperBackend } from './tts';
import { audioMeters, makeAnalyser } from './audioLevels';

export function createPiperBackend(onError?: (msg: string) => void): PiperBackend {
  let ctx: AudioContext | null = null;
  const audio = () => (ctx ??= new AudioContext());
  // Zuhören-Reparatur: „leiser stellen statt abbrechen“ – Faktor für den gerade laufenden und alle folgenden Sätze
  let duckFactor = 1;
  let currentGain: { node: GainNode; base: number } | null = null;
  const applyDuck = () => {
    if (currentGain) currentGain.node.gain.value = currentGain.base * duckFactor;
  };

  return {
    duck(on: boolean) {
      duckFactor = on ? 0.25 : 1;
      applyDuck();
    },

    async synth(text, lang, lengthScale) {
      const r = await window.jarvis.piperSynth(text, lang, lengthScale);
      if (!r.ok || !r.value) {
        if (r.error && r.error !== 'Abgebrochen.') onError?.(r.error);
        return null;
      }
      return r.value;
    },

    // 0.99: Edge-Online-Stimme über den Hauptprozess (Kanal 'edge:synth'); null = offline/Fehler → Ersatzstimme
    async synthEdge(text, shortName) {
      try {
        const r = await window.jarvis.edgeSynth(text, shortName);
        if (!r.ok || !r.value) return null;
        return r.value;
      } catch {
        return null;
      }
    },

    play(wav, volume = 1) {
      let source: AudioBufferSourceNode | null = null;
      let finish: () => void = () => undefined;
      let stopped = false;
      const done = new Promise<void>((resolve) => {
        finish = resolve;
      });
      (async () => {
        try {
          const ac = audio();
          if (ac.state === 'suspended') await ac.resume();
          const buf = await ac.decodeAudioData(wav.slice(0));
          if (stopped) return finish();
          source = ac.createBufferSource();
          source.buffer = buf;
          // V1: Lautstärke (0…1) über einen Verstärker-Knoten; die Animation misst vor der Lautstärke (bleibt lebendig)
          const gain = ac.createGain();
          const base = Math.max(0, Math.min(1, volume));
          currentGain = { node: gain, base };
          gain.gain.value = base * duckFactor;
          source.connect(gain).connect(ac.destination);
          // 3D-Kern: Messung direkt am Ton, der gerade aus dem Lautsprecher kommt → Animation synchron
          const an = makeAnalyser(ac);
          source.connect(an);
          audioMeters.voice.attach(an);
          source.onended = () => {
            audioMeters.voice.attach(null);
            finish();
          };
          source.start();
        } catch (e) {
          onError?.('Piper-Audio konnte nicht abgespielt werden.');
          finish();
        }
      })();
      return {
        done,
        stop() {
          stopped = true;
          audioMeters.voice.attach(null);
          try {
            source?.stop();
          } catch {
            /* schon beendet */
          }
          finish();
        }
      };
    },

    cancel() {
      void window.jarvis.piperCancel();
    }
  };
}

