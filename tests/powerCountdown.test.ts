import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createPowerCountdown, powerArgs } from '../src/shared/powerCountdown';

describe('0.38.3: 30-Sekunden-Countdown vor Herunterfahren/Neustart', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());
  const make = () => {
    const execute = vi.fn();
    const notify = vi.fn();
    const c = createPowerCountdown({ execute, notify, log: () => undefined });
    return { c, execute, notify };
  };
  it('führt erst nach 30 Sekunden aus', () => {
    const { c, execute, notify } = make();
    c.start('shutdown');
    expect(notify).toHaveBeenLastCalledWith(expect.objectContaining({ action: 'shutdown' }));
    vi.advanceTimersByTime(29_900);
    expect(execute).not.toHaveBeenCalled();
    vi.advanceTimersByTime(200);
    expect(execute).toHaveBeenCalledWith('shutdown');
    expect(notify).toHaveBeenLastCalledWith(null);
  });
  it('Abbrechen verhindert die Ausführung', () => {
    const { c, execute } = make();
    c.start('restart');
    vi.advanceTimersByTime(10_000);
    expect(c.abort('Stimme: Stopp')).toBe(true);
    vi.advanceTimersByTime(60_000);
    expect(execute).not.toHaveBeenCalled();
    expect(c.abort()).toBe(false);
  });
  it('Befehle danach ohne weitere Wartezeit', () => {
    expect(powerArgs('shutdown')).toEqual(['/s', '/t', '0']);
    expect(powerArgs('restart')).toEqual(['/r', '/t', '0']);
    expect(powerArgs('logoff')).toEqual(['/l']);
  });
});
