import { describe, expect, it } from 'vitest';
import { FRESHEN_AFTER_MS, FRESHEN_IDLE_MS, shouldFreshen } from '../src/shared/freshen';

const base = { uptimeMs: FRESHEN_AFTER_MS + 1, idleMs: FRESHEN_IDLE_MS + 1, conversation: false, speaking: false, busy: false, critical: false };
describe('0.46.1: Auffrischung nach 24 h', () => {
  it('nur nach 24 h und 30 min Ruhe', () => {
    expect(shouldFreshen(base)).toBe(true);
    expect(shouldFreshen({ ...base, uptimeMs: FRESHEN_AFTER_MS - 1 })).toBe(false);
    expect(shouldFreshen({ ...base, idleMs: 60_000 })).toBe(false);
  });
  it('nie bei Notfall, Gespräch, Sprechen, Arbeit', () => {
    for (const k of ['conversation', 'speaking', 'busy', 'critical'] as const) expect(shouldFreshen({ ...base, [k]: true }), k).toBe(false);
  });
});
