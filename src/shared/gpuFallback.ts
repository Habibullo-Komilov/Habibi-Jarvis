// 0.95: GPU-Rückfall – reine Logik. Stürzt der Renderer mit „launch-failed“ ab (Grafiktreiber/Sitzung),
// startet Jarvis EINMAL ohne Hardwarebeschleunigung neu. Das Flag steht in den Einstellungen
// (settings.json → gpuFallback) und wird vor app.ready gelesen; in Einstellungen → Erweitert zurücksetzbar.

export interface GpuFlag {
  disabled: boolean;
  reason?: string;
  at?: number;
}

/** settings.json-Inhalt (roh) → Flag lesen, ohne je zu werfen */
export function readGpuFlag(settingsRaw: unknown): GpuFlag {
  try {
    const o = settingsRaw as { gpuFallback?: unknown } | null;
    return { disabled: o?.gpuFallback === true };
  } catch {
    return { disabled: false };
  }
}

export type GpuAction = 'relaunch-without-gpu' | 'reload' | 'ignore';

/** Was tun bei render-process-gone? launch-failed + GPU noch an → Flag setzen + Neustart ohne GPU (genau einmal). */
export function decideGpuAction(reason: string, alreadyDisabled: boolean): GpuAction {
  if (reason === 'clean-exit') return 'ignore';
  if (reason === 'launch-failed' && !alreadyDisabled) return 'relaunch-without-gpu';
  return 'reload';
}

export const GPU_FALLBACK_NOTE =
  'Jarvis läuft gerade ohne Grafikbeschleunigung (Sicherheits-Modus nach einem Grafik-Absturz). Das ist langsamer, aber stabil. Zurücksetzen: Einstellungen → Erweitert → „Grafikbeschleunigung wieder einschalten“.';
