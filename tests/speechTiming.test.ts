import { describe, expect, it } from 'vitest';
import { endSilence } from '../src/shared/speechTiming';

describe('0.49: schneller antworten', () => {
  it('kürzere Stille am Ende, mit Schalter für mehr Zeit', () => {
    expect(endSilence(false)).toEqual({ conversation: 1600, button: 1800 });
    expect(endSilence(true)).toEqual({ conversation: 2500, button: 2600 });
  });
});
