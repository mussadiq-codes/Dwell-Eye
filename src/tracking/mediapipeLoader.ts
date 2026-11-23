/**
 * Robust MediaPipe startup for Dwell Eye.
 * Prefer assets served by Vite from public/mediapipe; fall back to official
 * network locations, with bounded waits and actionable errors.
 * The face model is downloaded explicitly, so a blocked model fetch can't
 * leave FaceLandmarker.createFromOptions waiting indefinitely.
 */
import { FaceLandmarker, FilesetResolver } from '@mediapipe/tasks-vision';
import { SETTINGS } from './config';

type Report = (message: string) => void;
const LOCAL_WASM = '/mediapipe/wasm';
const LOCAL_MODEL = '/mediapipe/face_landmarker.task';

function errorMessage(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
}

export async function bounded<T>(promise: Promise<T>, timeoutMs: number, label: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error(`${label} took too long (${Math.round(timeoutMs / 1000)} seconds). Check your network, or run prepare_mediapipe.bat to install offline assets.`)), timeoutMs);
      }),
    ]);
  } finally {
    if (timer !== undefined) clearTimeout(timer);
  }
}

async function localWasmAvailable(): Promise<boolean> {
  try {
    const response = await bounded(fetch(`${LOCAL_WASM}/vision_wasm_internal.js`, {method: 'HEAD', cache: 'no-store'}), 3000, 'Local MediaPipe check');
    const contentType = response.headers.get('content-type') || '';
    // Vite serves index.html for missing application paths. Avoid false positives.
    return response.ok && !contentType.includes('text/html');
  } catch { return false; }
}

async function loadWasm(report: Report) {
  const localAvailable = await localWasmAvailable();
  const paths = Array.from(new Set([
    ...(localAvailable ? [LOCAL_WASM] : []),
    SETTINGS.wasmUrl,
  ]));
  const failures: string[] = [];
  for (const path of paths) {
    const local = path.startsWith('/');
    report(local ? 'Loading locally installed MediaPipe WebAssembly…' : 'Downloading MediaPipe WebAssembly from the official CDN…');
    try {
      return await bounded(FilesetResolver.forVisionTasks(path), local ? 12000 : 20000, 'MediaPipe WebAssembly initialization');
    } catch (e) { failures.push(`${path}: ${errorMessage(e)}`); }
  }
  throw new Error(`MediaPipe WebAssembly could not load. ${failures.join(' | ')}. Run prepare_mediapipe.bat, then restart the frontend.`);
}

async function downloadModel(url: string, timeoutMs: number): Promise<Uint8Array> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, {signal: controller.signal, cache: 'default'});
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    if ((response.headers.get('content-type') || '').includes('text/html')) {
      throw new Error('Received HTML, not a .task model. Check the model URL.');
    }
    const buffer = new Uint8Array(await response.arrayBuffer());
    if (buffer.byteLength < 100_000) throw new Error('File too small to be the face landmark model');
    return buffer;
  } catch (e) {
    if (controller.signal.aborted) throw new Error(`Timed out after ${Math.round(timeoutMs / 1000)} seconds`);
    throw e;
  } finally { clearTimeout(timer); }
}

async function loadModel(report: Report): Promise<Uint8Array> {
  const paths = Array.from(new Set([LOCAL_MODEL, SETTINGS.modelUrl]));
  const failures: string[] = [];
  for (const path of paths) {
    const local = path.startsWith('/');
    report(local ? 'Checking local Face Landmarker model…' : 'Downloading Face Landmarker model (internet required on first setup)…');
    try {
      return await downloadModel(path, local ? 5000 : 35000);
    } catch (e) { failures.push(`${path}: ${errorMessage(e)}`); }
  }
  throw new Error(`Face model download failed. ${failures.join(' | ')}. Run prepare_mediapipe.bat, or manually place face_landmarker.task in public/mediapipe/.`);
}

export async function startLandmarker(report: Report): Promise<FaceLandmarker> {
  const modelAssetBuffer = await loadModel(report);
  const fileset = await loadWasm(report);
  // CPU-first avoids GPU/WebGL driver stalls; it remains suitable for the
  // low-frame-rate CPU-only development target. Do not fall back to GPU here.
  report('Face model downloaded. Starting MediaPipe on CPU…');
  try {
    const task = FaceLandmarker.createFromOptions(fileset, {
      baseOptions: {modelAssetBuffer, delegate: 'CPU'},
      runningMode: 'VIDEO', numFaces: 2, outputFaceBlendshapes: false,
    });
    return await bounded(task, 30000, 'MediaPipe CPU face-landmark model');
  } catch (e) {
    throw new Error(`MediaPipe runtime did not initialize: ${errorMessage(e)}. Close other camera applications, restart Chrome, and retry.`);
  }
}
