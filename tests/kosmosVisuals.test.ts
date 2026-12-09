import { describe, expect, it } from 'vitest';
import { computeVisualFrame, countExtendedFingers, fpsStepFor, initialVisualState, pinchToBloom, shapeForFingerCount, toShaderUniforms, twoHandZoom, type HandLandmarks } from '../src/shared/kosmosVisuals';

/** Baut eine synthetische Hand: gestreckte Finger zeigen nach oben (y klein). */
function makeHand(extended: number, palmX = 0.5, pinchClose = false): HandLandmarks {
  const hand: HandLandmarks = Array.from({ length: 21 }, () => ({ x: palmX, y: 0.8 }));
  hand[0] = { x: palmX, y: 0.95 }; // Handgelenk
  hand[9] = { x: palmX, y: 0.7 }; // Handfläche
  const pips = [6, 10, 14, 18];
  const tips = [8, 12, 16, 20];
  for (let i = 0; i < 4; i++) {
    hand[pips[i]!] = { x: palmX + (i - 1.5) * 0.05, y: 0.55 };
    hand[tips[i]!] = i < extended ? { x: palmX + (i - 1.5) * 0.05, y: 0.3 } : { x: palmX + (i - 1.5) * 0.05, y: 0.65 };
  }
  // Daumen: gestreckt = weit von Landmark 9 entfernt
  hand[3] = { x: palmX - 0.08, y: 0.7 };
  hand[4] = extended >= 5 ? { x: palmX - 0.25, y: 0.5 } : pinchClose ? { x: hand[8]!.x, y: hand[8]!.y } : { x: palmX - 0.05, y: 0.72 };
  return hand;
}

describe('kosmosVisuals', () => {
  it('Fingerzahl-Mapping 0–5 → Formen', () => {
    expect(shapeForFingerCount(1)).toBe('tube');
    expect(shapeForFingerCount(2)).toBe('cube');
    expect(shapeForFingerCount(3)).toBe('torus');
    expect(shapeForFingerCount(4)).toBe('sphere');
    expect(shapeForFingerCount(5)).toBe('bluetenring');
    expect(shapeForFingerCount(0)).toBe('ruhe');
  });
  it('Fingerzählung an synthetischer Hand', () => {
    expect(countExtendedFingers(makeHand(2))).toBe(2);
    expect(countExtendedFingers(makeHand(4))).toBe(4);
    expect(countExtendedFingers(makeHand(5))).toBe(5);
    expect(countExtendedFingers(makeHand(0))).toBe(0);
  });
  it('Pinch: geschlossene Finger → Blüte zu, offene Hand → auf', () => {
    expect(pinchToBloom(makeHand(1, 0.5, true))).toBeLessThan(0.2);
    expect(pinchToBloom(makeHand(5))).toBeGreaterThan(0.4);
  });
  it('Zwei-Hand-Abstand → Zoom', () => {
    expect(twoHandZoom(makeHand(5, 0.2), makeHand(5, 0.8))).toBeGreaterThan(twoHandZoom(makeHand(5, 0.45), makeHand(5, 0.55)));
  });
  it('FPS-Wächter senkt Punktezahl/DPR', () => {
    expect(fpsStepFor(60).pointCount).toBe(40000);
    expect(fpsStepFor(25).pointCount).toBe(14000);
    expect(fpsStepFor(10).dprCap).toBe(1);
  });
  it('Kamera aus → Visuals aus', () => {
    const { params } = computeVisualFrame(initialVisualState(), { cameraOn: false, hands: [makeHand(5)], dtSeconds: 0.016, fps: 60 });
    expect(params.active).toBe(false);
    expect(params.message).toContain('Kamera ist aus');
  });
  it('Frame: 5 Finger → Blütenring mit Morph, Uniforms als Daten', () => {
    let state = initialVisualState();
    let params;
    for (let i = 0; i < 40; i++) {
      const r = computeVisualFrame(state, { cameraOn: true, hands: [makeHand(5)], dtSeconds: 0.016, fps: 60 });
      state = r.state; params = r.params;
    }
    expect(params!.shape).toBe('bluetenring');
    expect(params!.morph).toBe(1);
    expect(params!.fingerCount).toBe(5);
    const u = toShaderUniforms(params!);
    expect(u.uShapeTo).toBe(5);
    expect(u.uPointCount).toBe(40000);
  });
  it('Keine Hand → Ruheform mit ehrlicher Meldung', () => {
    const { params } = computeVisualFrame(initialVisualState(), { cameraOn: true, hands: [], dtSeconds: 0.016, fps: 60 });
    expect(params.shape).toBe('ruhe');
    expect(params.message).toContain('Keine Hand');
  });
});
