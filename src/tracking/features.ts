import type { NormalizedLandmark } from '@mediapipe/tasks-vision';
import { SETTINGS } from './config';

export type EyeFeature = [number, number];
export type PosePoint = [number, number];
export type Geometry = { valid: boolean; message: string; center: [number, number]; width: number };

const point = (landmarks: NormalizedLandmark[], idx: number) => landmarks[idx];
function eyeRatio(l: NormalizedLandmark[], iris: number, corner1: number, corner2: number, top: number, bottom: number) {
  const irisPt = point(l, iris), c1 = point(l, corner1), c2 = point(l, corner2);
  const upper = point(l, top), lower = point(l, bottom);
  if (![irisPt, c1, c2, upper, lower].every(Boolean)) return null;
  // Measure in the eye-corner coordinate system, not in units of the blinking
  // eyelid aperture. The old y/eyelid-height measurement moved when the user
  // blinked and could have almost no usable vertical variation.
  const left = c1.x < c2.x ? c1 : c2;
  const right = c1.x < c2.x ? c2 : c1;
  const dx = right.x - left.x, dy = right.y - left.y;
  const eyeWidth = Math.hypot(dx, dy);
  const aperture = Math.hypot(lower.x - upper.x, lower.y - upper.y);
  if (eyeWidth < 0.018 || aperture / eyeWidth < 0.085) return null;
  const fromLeftX = irisPt.x - left.x, fromLeftY = irisPt.y - left.y;
  const u = (fromLeftX * dx + fromLeftY * dy) / (eyeWidth * eyeWidth);
  const v = (fromLeftY * dx - fromLeftX * dy) / (eyeWidth * eyeWidth);
  if (![u, v].every(Number.isFinite) || u < -0.2 || u > 1.2 || v < -0.5 || v > 0.5) return null;
  return [u, v] as EyeFeature;
}

/** Landmarker returns camera-space iris features, not direct screen gaze. */
export function extractEyeFeature(l: NormalizedLandmark[]): EyeFeature | null {
  if (l.length < 478) return null;
  const one = eyeRatio(l, 468, 33, 133, 159, 145);
  const two = eyeRatio(l, 473, 362, 263, 386, 374);
  if (!one || !two) return null;
  return [(one[0] + two[0]) / 2, (one[1] + two[1]) / 2];
}

export function extractPosePoints(l: NormalizedLandmark[]): PosePoint[] {
  return [1, 152, 33, 263, 61, 291].map(i => [l[i].x, l[i].y]);
}

export function checkGeometry(l: NormalizedLandmark[]): Geometry {
  const xs = l.map(p => p.x), ys = l.map(p => p.y);
  const width = Math.max(...xs) - Math.min(...xs);
  const centerX = (Math.min(...xs) + Math.max(...xs)) / 2;
  const centerY = (Math.min(...ys) + Math.max(...ys)) / 2;
  // A mirrored camera view reverses the horizontal correction instructions.
  const mirrorX = 1 - centerX;
  const center: [number, number] = [centerX, centerY];
  const base = (valid: boolean, message: string): Geometry => ({valid, message, center, width});
  if (width < SETTINGS.minFaceWidth) return base(false, 'Move slightly closer to the camera');
  if (width > SETTINGS.maxFaceWidth) return base(false, 'Move slightly away from the camera');
  if (mirrorX < SETTINGS.centerXMin) return base(false, 'Move your head slightly right');
  if (mirrorX > SETTINGS.centerXMax) return base(false, 'Move your head slightly left');
  if (centerY < SETTINGS.centerYMin) return base(false, 'Move your head slightly down');
  if (centerY > SETTINGS.centerYMax) return base(false, 'Move your head slightly up');
  return base(true, 'Head position correct');
}

export function medianFeature(samples: EyeFeature[]): EyeFeature {
  const sorted = (col: number) => samples.map(s => s[col]).sort((a, b) => a - b);
  const u = sorted(0), v = sorted(1), at = Math.floor(u.length / 2);
  return [u[at], v[at]];
}
