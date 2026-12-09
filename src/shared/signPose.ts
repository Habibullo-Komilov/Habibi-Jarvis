export const SIGN_POSE_FEATURE_LENGTH = 132;
export const SIGN_POSE_MAX_DISTANCE = 0.25;
export const MAX_SIGN_POSE_EXAMPLES = 100;
export const MAX_SIGN_POSE_LABEL_LENGTH = 40;

const LANDMARK_COUNT = 21;
const FEATURES_PER_HAND = 66;

export interface SignPosePoint {
  x: number;
  y: number;
  z: number;
}

export interface SignPoseHand {
  landmarks: readonly SignPosePoint[];
  handedness?: string | null;
  center?: { x: number; y: number } | null;
}

export interface SignPoseExample {
  label: string;
  features: number[];
}

export function normalizeSignPose(hands: readonly SignPoseHand[]): number[] | null {
  if (!hands.length) return null;

  const slots: Array<number[] | null> = [null, null];
  for (const hand of hands) {
    if (!Array.isArray(hand.landmarks) || hand.landmarks.length < LANDMARK_COUNT) continue;

    const points = hand.landmarks.slice(0, LANDMARK_COUNT);
    if (!points.every((point) => point && [point.x, point.y, point.z].every(Number.isFinite))) continue;

    const side = hand.handedness?.toLowerCase();
    let slot = side === 'left' ? 0 : side === 'right' ? 1 : -1;
    if (slot < 0 || slots[slot] !== null) slot = slots.findIndex((value) => value === null);
    if (slot < 0) continue;

    const wrist = points[0];
    const middleMcp = points[9];
    const scale = Math.hypot(middleMcp.x - wrist.x, middleMcp.y - wrist.y, middleMcp.z - wrist.z);
    if (!Number.isFinite(scale) || scale < 1e-6) continue;

    const center = hand.center;
    const centerX = center && Number.isFinite(center.x)
      ? center.x
      : points.reduce((sum, point) => sum + point.x, 0) / LANDMARK_COUNT;
    const centerY = center && Number.isFinite(center.y)
      ? center.y
      : points.reduce((sum, point) => sum + point.y, 0) / LANDMARK_COUNT;
    const features = [1, centerX, centerY];
    for (const point of points) {
      features.push((point.x - wrist.x) / scale, (point.y - wrist.y) / scale, (point.z - wrist.z) / scale);
    }
    slots[slot] = features;
  }

  if (slots.every((slot) => slot === null)) return null;
  return slots.flatMap((slot) => slot ?? Array<number>(FEATURES_PER_HAND).fill(0));
}

export function isSignPoseExample(value: unknown): value is SignPoseExample {
  if (!value || typeof value !== 'object') return false;
  const candidate = value as Record<string, unknown>;
  return (
    typeof candidate.label === 'string' &&
    candidate.label.trim().length > 0 &&
    candidate.label.length <= MAX_SIGN_POSE_LABEL_LENGTH &&
    Array.isArray(candidate.features) &&
    candidate.features.length === SIGN_POSE_FEATURE_LENGTH &&
    candidate.features.every((feature) => typeof feature === 'number' && Number.isFinite(feature))
  );
}

export function classifySignPose(
  features: readonly number[] | null,
  examples: readonly SignPoseExample[],
  maxDistance = SIGN_POSE_MAX_DISTANCE
): { label: string; distance: number } | null {
  if (
    !features ||
    features.length !== SIGN_POSE_FEATURE_LENGTH ||
    !features.every(Number.isFinite) ||
    !Number.isFinite(maxDistance) ||
    maxDistance < 0
  ) {
    return null;
  }

  let closest: { label: string; distance: number } | null = null;
  for (const example of examples) {
    if (!isSignPoseExample(example)) continue;
    const squaredDistance = features.reduce((total, value, index) => total + (value - example.features[index]) ** 2, 0);
    const distance = Math.sqrt(squaredDistance / SIGN_POSE_FEATURE_LENGTH);
    if (!closest || distance < closest.distance) closest = { label: example.label, distance };
  }

  return closest && closest.distance <= maxDistance ? closest : null;
}
