// 0.38.3 SICHERHEIT (Vorfall 28.11.): Abmelden/Neustart/Herunterfahren erst nach 30 s Countdown.
// Reine Logik ohne Electron – dadurch mit Unit-Tests prüfbar, ohne den Laptop je auszuschalten.
export type PowerAction = 'logoff' | 'restart' | 'shutdown';

export const POWER_DELAY_MS = 30_000;

/** Befehl, der NACH Ablauf des Countdowns läuft (sofort, denn gewartet wurde schon) */
export function powerArgs(action: PowerAction): string[] {
  return action === 'logoff' ? ['/l'] : action === 'restart' ? ['/r', '/t', '0'] : ['/s', '/t', '0'];
}

export interface CountdownDeps {
  notify: (v: { action: PowerAction; until: number } | null) => void;
  execute: (action: PowerAction) => void;
  log: (msg: string) => void;
  now?: () => number;
  delayMs?: number;
}

export function createPowerCountdown(d: CountdownDeps) {
  const delay = d.delayMs ?? POWER_DELAY_MS;
  const now = d.now ?? Date.now;
  let pending: { action: PowerAction; timer: ReturnType<typeof setTimeout> } | null = null;
  return {
    start(action: PowerAction) {
      if (pending) clearTimeout(pending.timer);
      const until = now() + delay;
      const timer = setTimeout(() => {
        pending = null;
        d.notify(null);
        d.log(`Countdown abgelaufen – führe aus: ${action}`);
        d.execute(action);
      }, delay);
      pending = { action, timer };
      d.notify({ action, until });
      d.log(`Countdown gestartet (${Math.round(delay / 1000)} s): ${action}`);
      return until;
    },
    abort(why = ''): boolean {
      if (!pending) return false;
      clearTimeout(pending.timer);
      d.log(`Countdown abgebrochen: ${pending.action}${why ? ` (${why})` : ''}`);
      pending = null;
      d.notify(null);
      return true;
    },
    active: () => pending?.action ?? null
  };
}
