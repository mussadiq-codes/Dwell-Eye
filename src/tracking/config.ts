/** All thresholds are prototype defaults, not clinical performance guarantees. */
export const SETTINGS = {
  backendUrl: import.meta.env.VITE_TRACKING_WS || 'ws://127.0.0.1:8000/ws/tracking',
  wasmUrl: import.meta.env.VITE_MEDIAPIPE_WASM_URL || 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.32/wasm',
  modelUrl: import.meta.env.VITE_MEDIAPIPE_MODEL_URL || 'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task',
  frameIntervalMs: 85, // approximately 12 fps to prioritize 8GB CPU-only laptops
  settlingMs: 600,
  samplesPerTarget: 18,
  minFaceWidth: 0.22,
  maxFaceWidth: 0.68,
  centerXMin: 0.35,
  centerXMax: 0.65,
  centerYMin: 0.30,
  centerYMax: 0.72,
  maxYawDegrees: 28,
  maxPitchDegrees: 32,
  maxRollDegrees: 28,
  stabilityMs: 1900,
  maxCenterShift: 0.035,
  maxGazeAgeMs: 480,
} as const;

export const CALIBRATION_POINTS: [number, number][] = [
  [0.12, 0.17], [0.5, 0.17], [0.88, 0.17],
  [0.12, 0.5], [0.5, 0.5], [0.88, 0.5],
  [0.12, 0.83], [0.5, 0.83], [0.88, 0.83],
];
export const VALIDATION_POINTS: [number, number][] = [[0.28, 0.39], [0.72, 0.64], [0.5, 0.73]];
