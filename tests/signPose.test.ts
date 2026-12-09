import { describe, expect, it } from 'vitest';
import { classifySignPose, normalizeSignPose, type SignPoseHand } from '../src/shared/signPose';

const hand: SignPoseHand = {
  handedness: 'Right',
  center: { x: 0.5, y: 0.4 },
  landmarks: Array.from({ length: 21 }, (_, index) => ({
    x: index === 9 ? 0 : index * 0.01,
    y: index === 9 ? 1 : index * 0.02,
    z: index * 0.001
  }))
};

describe('sign pose templates', () => {
  it('normalizes one hand into a fixed-length feature vector', () => {
    const features = normalizeSignPose([hand]);

    expect(features).toHaveLength(132);
    expect(features?.every(Number.isFinite)).toBe(true);
  });

  it('matches a taught pose and rejects a distant pose', () => {
    const features = normalizeSignPose([hand]);
    expect(features).not.toBeNull();
    const examples = [{ label: 'Danke', features: features! }];

    expect(classifySignPose(features, examples)?.label).toBe('Danke');
    expect(classifySignPose(features!.map((value) => value + 1), examples)).toBeNull();
  });

  it('ignores hands with incomplete landmark data', () => {
    expect(normalizeSignPose([{ ...hand, landmarks: hand.landmarks.slice(0, 20) }])).toBeNull();
  });
});
