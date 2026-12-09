import { describe, expect, it } from 'vitest';
import { SIGN_POSE_FEATURE_LENGTH } from '../src/shared/signPose';
import {
  buildSignSentence,
  dtwDistance,
  frameDistance,
  parseSignLibrary,
  prepareSequence,
  recognizeSequence,
  resampleSequence,
  sequenceEnergy,
  serializeSignLibrary,
  signCommandText,
  trimSequence,
  type SignSequenceExample
} from '../src/shared/signDtw';

/** Synthetische Gebärde: Merkmal 3 (Handgelenk-x der linken Hand) folgt einer Kurve, Rest ruhig. */
function makeSeq(kind: 'wave' | 'circle' | 'still', frames = 30, speed = 1): number[][] {
  const out: number[][] = [];
  for (let i = 0; i < frames; i++) {
    const t = (i / Math.max(1, frames - 1)) * speed;
    const f = new Array<number>(SIGN_POSE_FEATURE_LENGTH).fill(0);
    f[0] = 1;
    if (kind === 'wave') {
      f[3] = Math.sin(t * Math.PI * 2) * 0.8;
      f[4] = Math.cos(t * Math.PI * 2) * 0.3;
    } else if (kind === 'circle') {
      f[3] = Math.sin(t * Math.PI * 2) * 0.8;
      f[4] = Math.sin(t * Math.PI * 4) * 0.8;
      f[6] = 0.9;
      // andere Fingerhaltung: viele Merkmale unterscheiden sich (wie bei echten, verschiedenen Gebärden)
      for (let j = 10; j < 34; j++) f[j] = 0.55 + Math.sin(t * Math.PI * 2 + j) * 0.25;
    } else {
      f[3] = 0.1;
      f[4] = 0.1;
    }
    out.push(f);
  }
  return out;
}

function example(label: string, kind: 'wave' | 'circle', frames = 30): SignSequenceExample {
  return { id: `id-${label}-${frames}`, label, frames: prepareSequence(makeSeq(kind, frames))!, createdAt: 1 };
}

describe('signDtw', () => {
  it('frameDistance ist 0 bei gleichen Bildern', () => {
    const a = makeSeq('wave')[0];
    expect(frameDistance(a, a)).toBe(0);
  });

  it('DTW: gleiche Gebärde = kleiner Abstand, andere Gebärde = großer Abstand', () => {
    const wave = prepareSequence(makeSeq('wave'))!;
    const wave2 = prepareSequence(makeSeq('wave', 34))!;
    const circle = prepareSequence(makeSeq('circle'))!;
    expect(dtwDistance(wave, wave2)).toBeLessThan(0.05);
    expect(dtwDistance(wave, circle)).toBeGreaterThan(0.12);
  });

  it('DTW ist robust bei anderem Tempo (mehr Bilder, gleiche Bewegung)', () => {
    const slow = prepareSequence(makeSeq('wave', 60))!;
    const fast = prepareSequence(makeSeq('wave', 18))!;
    expect(dtwDistance(slow, fast)).toBeLessThan(0.08);
  });

  it('prepareSequence verwirft zu kurze und bewegungslose Folgen', () => {
    expect(prepareSequence(makeSeq('wave', 4))).toBeNull();
    expect(prepareSequence(makeSeq('still', 30))).toBeNull();
    expect(sequenceEnergy(makeSeq('still'))).toBeLessThan(0.002);
  });

  it('resampleSequence liefert die Ziel-Länge', () => {
    expect(resampleSequence(makeSeq('wave', 12), 40)).toHaveLength(40);
    expect(resampleSequence(makeSeq('wave', 90), 40)).toHaveLength(40);
  });

  it('trimSequence schneidet stille Ränder ab', () => {
    const still = makeSeq('still', 6);
    const wave = makeSeq('wave', 20);
    const trimmed = trimSequence([...still, ...wave, ...still]);
    expect(trimmed.length).toBeLessThan(32);
    expect(trimmed.length).toBeGreaterThanOrEqual(18);
  });

  it('recognizeSequence erkennt die trainierte Gebärde und lehnt fremde ab', () => {
    const lib = [example('Hallo', 'wave'), example('Hallo', 'wave', 36), example('Danke', 'circle')];
    const hit = recognizeSequence(makeSeq('wave', 26), lib);
    expect(hit?.label).toBe('Hallo');
    expect(hit?.accepted).toBe(true);
    const miss = recognizeSequence(makeSeq('circle', 26), [example('Hallo', 'wave')]);
    expect(miss?.accepted).toBe(false);
  });

  it('recognizeSequence verlangt Vorsprung vor dem zweitbesten Wort', () => {
    const lib = [example('Hallo', 'wave'), example('Winken', 'wave')];
    const r = recognizeSequence(makeSeq('wave', 30), lib);
    expect(r?.accepted).toBe(false);
    expect(r?.alternatives).toHaveLength(2);
  });

  it('Bibliothek: Export/Import-Runde und kaputte Einträge werden verworfen', () => {
    const lib = [example('Hallo', 'wave')];
    const parsed = parseSignLibrary(JSON.parse(serializeSignLibrary(lib)));
    expect(parsed.examples).toHaveLength(1);
    expect(parsed.dropped).toBe(0);
    const bad = parseSignLibrary([{ label: 'X' }, null, 42]);
    expect(bad.examples).toHaveLength(0);
    expect(bad.dropped).toBe(3);
  });

  it('Satzbau nur aus erkannten Wörtern', () => {
    expect(buildSignSentence(['hallo', 'danke'])).toBe('Hallo danke.');
    expect(buildSignSentence([])).toBe('');
    expect(signCommandText(['öffne', 'word'])).toBe('öffne word');
  });
});
