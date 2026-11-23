import { FaceLandmarker, type NormalizedLandmark } from '@mediapipe/tasks-vision';

const PARTS = [
  FaceLandmarker.FACE_LANDMARKS_FACE_OVAL,
  FaceLandmarker.FACE_LANDMARKS_LEFT_EYE,
  FaceLandmarker.FACE_LANDMARKS_RIGHT_EYE,
  FaceLandmarker.FACE_LANDMARKS_LEFT_EYEBROW,
  FaceLandmarker.FACE_LANDMARKS_RIGHT_EYEBROW,
  FaceLandmarker.FACE_LANDMARKS_LEFT_IRIS,
  FaceLandmarker.FACE_LANDMARKS_RIGHT_IRIS,
];

export function drawLandmarks(canvas: HTMLCanvasElement, video: HTMLVideoElement,
                              points: NormalizedLandmark[] | undefined, enabled: boolean) {
  if (canvas.width !== video.videoWidth) canvas.width = video.videoWidth;
  if (canvas.height !== video.videoHeight) canvas.height = video.videoHeight;
  const ctx = canvas.getContext('2d'); if (!ctx) return;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  if (!enabled || !points) return;
  const w = canvas.width, h = canvas.height;
  ctx.lineWidth = Math.max(1.1, w / 700); ctx.strokeStyle = 'rgba(29, 250, 231, .8)';
  for (const part of PARTS) for (const c of part) {
    const start = points[c.start], end = points[c.end];
    if (!start || !end) continue;
    ctx.beginPath(); ctx.moveTo(start.x * w, start.y * h);
    ctx.lineTo(end.x * w, end.y * h); ctx.stroke();
  }
  ctx.fillStyle = '#5ffff0';
  for (let i = 0; i < points.length; i += 9) {
    const p = points[i]; ctx.beginPath(); ctx.arc(p.x * w, p.y * h, 1.2, 0, 2 * Math.PI); ctx.fill();
  }
  for (const id of [1, 4, 33, 133, 362, 263, 468, 473, 469, 470, 471, 472, 474, 475, 476, 477]) {
    const p = points[id]; if (!p) continue;
    ctx.beginPath(); ctx.arc(p.x * w, p.y * h, 2.7, 0, Math.PI * 2); ctx.fill();
  }
}
