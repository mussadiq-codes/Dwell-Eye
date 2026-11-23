import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { FaceLandmarker, FilesetResolver, type NormalizedLandmark } from '@mediapipe/tasks-vision';
import { SETTINGS, CALIBRATION_POINTS, VALIDATION_POINTS } from './config';
import { checkGeometry, extractEyeFeature, extractPosePoints, medianFeature, type EyeFeature } from './features';
import { drawLandmarks } from './landmarks';
import { NumericalConnection, type TrackingMessage } from './connection';
import { DwellEngine } from './dwell';
import './tracking.css';

type Phase = 'off' | 'starting' | 'setup' | 'calibration' | 'fitting' | 'validation' | 'result' | 'tracking' | 'paused' | 'lost';
type Sample = {feature: EyeFeature; target: [number, number]};

export default function TrackingApp() {
  const [phase, setCurrentPhase] = useState<Phase>('off');
  const phaseRef = useRef<Phase>('off');
  const changePhase = useCallback((next: Phase) => { phaseRef.current = next; setCurrentPhase(next); }, []);
  // This flag now controls a genuine Dwell Eye page, not a modal dialog.
  // The camera/video DOM remains mounted when the keyboard is displayed.
  const [dialogOpen, setDialogOpen] = useState(false);
  const [mode, setMode] = useState<'choose' | 'simulation' | 'camera'>('choose');
  const simulationRef = useRef(false);
  const simPointer = useRef<[number, number] | null>(null);
  const [consent, setConsent] = useState(false);
  const [error, setError] = useState('');
  const [instruction, setInstruction] = useState('Start your camera to check your position');
  const [ready, setReady] = useState(false);
  const [showLandmarks, setShowLandmarks] = useState(true);
  const [showGazePointer, setShowGazePointer] = useState(false);
  const showGazeRef = useRef(false);
  const [showMiniPreview, setShowMiniPreview] = useState(false);
  const [pointIndex, setPointIndex] = useState(0);
  const [pointProgress, setPointProgress] = useState(0);
  const [validationInfo, setValidationInfo] = useState<{ passed: boolean; mean: number; max: number } | null>(null);
  const [connectionReady, setConnectionReady] = useState(false);
  const [stablePercent, setStablePercent] = useState(0);
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const landmarkerRef = useRef<FaceLandmarker | null>(null);
  const connRef = useRef<NumericalConnection | null>(null);
  const dwellRef = useRef(new DwellEngine());
  const frameRef = useRef<number>(0);
  const lastFrameAt = useRef(-Infinity);
  const previousCenter = useRef<[number, number] | null>(null);
  const stabilityStart = useRef(0);
  const readyRef = useRef(false);
  const faceValidRef = useRef(false);
  const overrideAlignment = useRef(false);
  const [assisted, setAssisted] = useState(false);
  const latestPose = useRef<{yaw: number; pitch: number; roll: number; at: number} | null>(null);
  const sampleState = useRef<{point: number; started: number; samples: EyeFeature[]}>({point: 0, started: 0, samples: []});
  const calibrationData = useRef<Sample[]>([]);
  const validationData = useRef<Sample[]>([]);
  const [backendVersion, setBackendVersion] = useState(0);
  const backendVersionRef = useRef(0);
  const gazeRef = useRef<[number, number] | null>(null);
  const capturedViewport = useRef<[number, number]>([innerWidth, innerHeight]);
  const runningRef = useRef(false);
  const lastInstruction = useRef('');
  const pointerRef = useRef<HTMLDivElement>(null);

  const openKeyboard = useCallback(() => {
    window.dispatchEvent(new Event('eyetalk:show-keyboard'));
  }, []);

  const clearGaze = useCallback(() => {
    gazeRef.current = null;
    dwellRef.current.reset();
    if (pointerRef.current) pointerRef.current.style.display = 'none';
  }, []);

  const stop = useCallback(() => {
    simulationRef.current = false; simPointer.current = null;
    runningRef.current = false;
    cancelAnimationFrame(frameRef.current);
    clearGaze();
    connRef.current?.close(); connRef.current = null;
    landmarkerRef.current?.close(); landmarkerRef.current = null;
    streamRef.current?.getTracks().forEach(track => track.stop()); streamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
    stabilityStart.current = 0; readyRef.current = false; faceValidRef.current = false;
    setReady(false); setConnectionReady(false); setDialogOpen(false);
    setValidationInfo(null); setAssisted(false); overrideAlignment.current = false;
    changePhase('off'); setInstruction('Camera stopped'); setError('');
  }, [changePhase, clearGaze]);

  const statusText = useCallback((message: string) => {
    if (lastInstruction.current !== message) {
      lastInstruction.current = message;
      setInstruction(message);
    }
  }, []);

  const handleMessage = useCallback((msg: TrackingMessage) => {
    if (msg.type === 'tracking') {
      if (msg.pose) latestPose.current = {...msg.pose, at: performance.now()};
      if (phaseRef.current !== 'tracking' || !msg.valid || !msg.gaze ||
          msg.calibration_version !== backendVersionRef.current ||
          typeof msg.timestamp_ms !== 'number' || performance.now() - msg.timestamp_ms > SETTINGS.maxGazeAgeMs) {
        if (phaseRef.current === 'tracking' && !msg.valid) clearGaze();
        return;
      }
      // Prevent selection when geometry/pose is invalid even if the mapping produced coordinates.
      if (!faceValidRef.current || !readyRef.current) { clearGaze(); return; }
      const px = msg.gaze[0] * innerWidth, py = msg.gaze[1] * innerHeight;
      gazeRef.current = msg.gaze;
      if (pointerRef.current) {
        pointerRef.current.style.display = showGazeRef.current ? 'block' : 'none';
        pointerRef.current.style.transform = `translate(${px - 11}px, ${py - 11}px)`;
      }
      const selectedPage = document.querySelector('main.page-typing');
      if (selectedPage && !selectedPage.hasAttribute('hidden') && !dialogOpenRef.current) {
        dwellRef.current.focus(px, py, performance.now());
      } else dwellRef.current.cancel();
    }
    if (msg.type === 'fit_result') {
      const version = msg.calibration_version ?? 0;
      backendVersionRef.current = version; setBackendVersion(version);
      sampleState.current = {point: 0, started: performance.now(), samples: []};
      setPointIndex(0); setPointProgress(0); changePhase('validation');
    }
    if (msg.type === 'validation_result') {
      setValidationInfo({passed: msg.passed === true, mean: msg.mean_error ?? 0, max: msg.max_error ?? 0});
      if (msg.calibration_version !== backendVersionRef.current) {
        setError('Calibration version mismatch. Please repeat calibration.');
        changePhase('result');
        return;
      }
      if (msg.passed && readyRef.current && connRef.current?.ready) {
        // Calibration really passed; proceed to the existing typing page automatically.
        clearGaze();
        changePhase('tracking');
        setDialogOpen(false);
        setError('');
        statusText('Calibration successful. Live gaze typing started.');
        openKeyboard();
      } else {
        changePhase('result');
        statusText(msg.passed
          ? 'Calibration passed. Recenter your face, then enter typing.'
          : 'Calibration needs improvement. Recalibrate to try again.');
      }
    }
    if (msg.type === 'error') {
      setError(`${msg.operation ? msg.operation + ': ' : ''}${msg.reason || 'Tracking backend error'}`);
      if (msg.operation === 'fit' || msg.operation === 'validate') changePhase('result');
    }
  }, [changePhase, clearGaze, statusText, openKeyboard]);
  const dialogOpenRef = useRef(false);
  useEffect(() => { dialogOpenRef.current = dialogOpen; if (dialogOpen) dwellRef.current.cancel(); }, [dialogOpen]);
  useEffect(() => { showGazeRef.current = showGazePointer; if (!showGazePointer && pointerRef.current) pointerRef.current.style.display = 'none'; }, [showGazePointer]);

  const runFrame = useCallback(() => {
    if (!runningRef.current) return;
    frameRef.current = requestAnimationFrame(runFrame);
    const now = performance.now();
    if (now - lastFrameAt.current < SETTINGS.frameIntervalMs) return;
    const video = videoRef.current, landmarker = landmarkerRef.current, canvas = canvasRef.current;
    if (!video || !landmarker || !canvas || !video.videoWidth || video.readyState < 2) return;
    lastFrameAt.current = now;
    let points: NormalizedLandmark[][];
    try { points = landmarker.detectForVideo(video, now).faceLandmarks; }
    catch { statusText('Camera detection temporarily unavailable'); clearGaze(); return; }
    if (points.length !== 1) {
      drawLandmarks(canvas, video, undefined, true);
      statusText(points.length > 1 ? 'Only one face may be visible' : 'Please position your face in front of the camera');
      faceValidRef.current = false; readyRef.current = false;
      stabilityStart.current = 0; previousCenter.current = null;
      setReady(false); setStablePercent(0); clearGaze();
      if (phaseRef.current === 'calibration' || phaseRef.current === 'validation') {
        sampleState.current.samples = []; sampleState.current.started = now; setPointProgress(0);
      }
      if (phaseRef.current === 'tracking') {changePhase('lost'); setDialogOpen(true);}
      return;
    }
    const landmarks = points[0];
    drawLandmarks(canvas, video, landmarks, landmarksEnabledRef.current);
    const feature = extractEyeFeature(landmarks);
    const geometry = checkGeometry(landmarks);
    const pose = latestPose.current;
    let message = geometry.message;
    let ok = geometry.valid;
    if (!feature) {ok = false; message = 'Keep both eyes open and clearly visible';}
    if (ok && (!pose || now - pose.at > 800)) {ok = false; message = 'Checking head rotation with the backend…';}
    if (ok && pose && (Math.abs(pose.yaw) > SETTINGS.maxYawDegrees || Math.abs(pose.pitch) > SETTINGS.maxPitchDegrees || Math.abs(pose.roll) > SETTINGS.maxRollDegrees)) {
      ok = false; message = 'Face the camera more directly';
    }
    if (!ok && overrideAlignment.current && !!feature && geometry.width >= 0.16 && geometry.width <= 0.8) {
      ok = true; message = 'Caregiver-assisted alignment: accuracy may be reduced';
    }
    if (previousCenter.current && (Math.hypot(geometry.center[0] - previousCenter.current[0], geometry.center[1] - previousCenter.current[1]) > SETTINGS.maxCenterShift)) {
      ok = false; message = 'Hold your head steady';
    }
    previousCenter.current = geometry.center;
    if (ok) {
      if (stabilityStart.current <= 0) stabilityStart.current = now;
      const fraction = Math.min(1, (now - stabilityStart.current) / SETTINGS.stabilityMs);
      setStablePercent(Math.round(fraction * 100));
      readyRef.current = fraction >= 1;
    } else {stabilityStart.current = 0; readyRef.current = false; setStablePercent(0);}
    faceValidRef.current = ok; setReady(readyRef.current);
    statusText(readyRef.current ? 'Head position correct. Hold still to continue.' : message);
    if (feature && connRef.current?.ready) {
      connRef.current.send('frame', {feature, video_width: video.videoWidth,
        video_height: video.videoHeight, pose_points: extractPosePoints(landmarks),
        calibration_version: backendVersionRef.current});
    }
    if (phaseRef.current === 'tracking' && !ok) {
      clearGaze(); changePhase('lost'); setDialogOpen(true);
    }
    if (phaseRef.current === 'lost' && readyRef.current && connRef.current?.ready && backendVersionRef.current > 0) {
      changePhase('paused'); statusText('Face recovered. Press Resume Tracking.');
    }
    if ((phaseRef.current === 'calibration' || phaseRef.current === 'validation') && feature) {
      if (!ok) {
        sampleState.current.started = now;
        sampleState.current.samples = [];
        setPointProgress(0);
        return;
      }
      const stage = phaseRef.current;
      const targets = stage === 'calibration' ? CALIBRATION_POINTS : VALIDATION_POINTS;
      const sample = sampleState.current;
      if (sample.point >= targets.length) return;
      if (sample.started === 0) sample.started = now;
      if (now - sample.started < SETTINGS.settlingMs) return;
      sample.samples.push(feature);
      setPointProgress(Math.floor(100 * sample.samples.length / SETTINGS.samplesPerTarget));
      if (sample.samples.length >= SETTINGS.samplesPerTarget) {
        const aggregate = medianFeature(sample.samples);
        const row: Sample = {feature: aggregate, target: targets[sample.point]};
        if (stage === 'calibration') calibrationData.current.push(row);
        else validationData.current.push(row);
        sample.point += 1; sample.started = now; sample.samples = [];
        setPointIndex(sample.point); setPointProgress(0);
        if (sample.point >= targets.length) {
          if (stage === 'calibration') {
            changePhase('fitting');
            connRef.current?.send('fit', {samples: calibrationData.current});
          } else {
            changePhase('fitting'); // waiting for independent validation result
            connRef.current?.send('validate', {samples: validationData.current});
          }
        }
      }
    }
  }, [changePhase, clearGaze, statusText]);
  const landmarksEnabledRef = useRef(true);
  useEffect(() => {landmarksEnabledRef.current = showLandmarks;}, [showLandmarks]);

  const start = useCallback(async () => {
    if (!consent) {setError('Please confirm permission to process numerical face and eye coordinates.'); return;}
    if (!navigator.mediaDevices?.getUserMedia) {setError('Webcam access requires localhost or HTTPS in a compatible browser.'); return;}
    stop(); setError(''); setDialogOpen(true); changePhase('starting');
    const streamHolder: {stream?: MediaStream} = {};
    try {
      const stream = await navigator.mediaDevices.getUserMedia({audio: false, video: {width: {ideal: 640}, height: {ideal: 480}, facingMode: 'user'}});
      streamHolder.stream = stream; streamRef.current = stream;
      if (!videoRef.current) throw new Error('Camera view was not initialized');
      videoRef.current.srcObject = stream;
      videoRef.current.muted = true; videoRef.current.playsInline = true;
      await videoRef.current.play();
      stream.getVideoTracks()[0]?.addEventListener('ended', () => {clearGaze(); changePhase('lost'); setError('Camera was disconnected. Stop and retry.'); setDialogOpen(true);});
      statusText('Loading the real MediaPipe face landmark model…');
      const fileset = await FilesetResolver.forVisionTasks(SETTINGS.wasmUrl);
      let model: FaceLandmarker;
      try {
        model = await FaceLandmarker.createFromOptions(fileset, {
          baseOptions: {modelAssetPath: SETTINGS.modelUrl, delegate: 'GPU'},
          runningMode: 'VIDEO', numFaces: 2, outputFaceBlendshapes: false,
        });
      } catch {
        model = await FaceLandmarker.createFromOptions(fileset, {
          baseOptions: {modelAssetPath: SETTINGS.modelUrl, delegate: 'CPU'},
          runningMode: 'VIDEO', numFaces: 2, outputFaceBlendshapes: false,
        });
      }
      landmarkerRef.current = model;
      const connection = new NumericalConnection();
      connRef.current = connection;
      connection.onMessage = handleMessage;
      connection.onDisconnect = () => {
        if (runningRef.current) {clearGaze(); changePhase('lost'); setError('Backend disconnected. Stop and restart the camera.'); setDialogOpen(true); setConnectionReady(false);}
      };
      await connection.open();
      setConnectionReady(true);
      runningRef.current = true;
      capturedViewport.current = [innerWidth, innerHeight];
      stabilityStart.current = 0; latestPose.current = null; previousCenter.current = null;
      changePhase('setup'); statusText('Position your face in the camera guide');
      frameRef.current = requestAnimationFrame(runFrame);
    } catch (e) {
      const message = e instanceof Error ? e.message : 'Unable to start camera';
      if (streamHolder.stream) streamHolder.stream.getTracks().forEach(t => t.stop());
      stop(); setDialogOpen(true); changePhase('off');
      setError((e instanceof DOMException && e.name === 'NotAllowedError') ? 'Camera permission denied. Allow camera access in browser settings, then Retry.' : message);
    }
  }, [consent, stop, changePhase, clearGaze, handleMessage, runFrame, statusText]);

  const beginCalibration = useCallback(() => {
    if (!readyRef.current || !connRef.current?.ready) return;
    clearGaze();
    calibrationData.current = []; validationData.current = [];
    sampleState.current = {point: 0, started: performance.now(), samples: []};
    setPointIndex(0); setPointProgress(0); setValidationInfo(null); setError('');
    capturedViewport.current = [innerWidth, innerHeight];
    connRef.current.send('reset');
    backendVersionRef.current = 0; setBackendVersion(0);
    changePhase('calibration'); setDialogOpen(true);
  }, [changePhase, clearGaze]);

  const resetCalibration = useCallback(() => {
    connRef.current?.send('reset');
    backendVersionRef.current = 0; setBackendVersion(0);
    clearGaze(); stabilityStart.current = 0; setReady(false); readyRef.current = false;
    changePhase('setup'); setPointIndex(0); setPointProgress(0); setDialogOpen(true);
    calibrationData.current = []; validationData.current = [];
  }, [changePhase, clearGaze]);

  const startTyping = () => {
    if (!validationInfo?.passed || !connRef.current?.ready) return;
    if (!readyRef.current) { setError('Please realign your head before starting tracking.'); return; }
    clearGaze(); changePhase('tracking'); setDialogOpen(false); setError('');
    openKeyboard();
  };

  useEffect(() => {
    const resize = () => {
      const [w, h] = capturedViewport.current;
      if (Math.abs(innerWidth - w) > 2 || Math.abs(innerHeight - h) > 2) {
        if (['calibration','fitting','validation','result','tracking','paused'].includes(phaseRef.current)) {
          resetCalibration(); setError('Viewport changed. Repeat calibration before gaze selection.');
        }
        capturedViewport.current = [innerWidth, innerHeight];
      }
    };
    addEventListener('resize', resize);
    return () => removeEventListener('resize', resize);
  }, [resetCalibration]);
  useEffect(() => () => {
    runningRef.current = false; cancelAnimationFrame(frameRef.current);
    streamRef.current?.getTracks().forEach(t => t.stop());
    connRef.current?.close(); landmarkerRef.current?.close(); dwellRef.current.reset();
  }, []);

  // The original HTML navigation announces route changes; this integration lets the
  // chooser behave like a normal page without replacing the existing Home/Help UI.
  useEffect(() => {
    const onNavigation = (event: Event) => {
      const detail = (event as CustomEvent<{page:string;chooseMode:boolean}>).detail;
      if (!detail) return;
      if (detail.page === 'typing') {
        if (detail.chooseMode === false) {setDialogOpen(false); return;}
        stop();
        setMode('choose');
        setDialogOpen(true);
        setError('');
      } else {
        if (phaseRef.current !== 'off' || simulationRef.current) stop();
        setDialogOpen(false);
        setMode('choose');
      }
    };
    addEventListener('eyetalk:navigation', onNavigation);
    // Home is the startup route. Typing is opened explicitly through Dwell Eye navigation.
    return () => removeEventListener('eyetalk:navigation', onNavigation);
  }, [stop]);

  // These are sibling <main> pages within .app-main. The old keyboard is hidden
  // only while choosing a mode, setting up the webcam, or calibrating.
  useLayoutEffect(() => {
    const typing = document.querySelector<HTMLElement>('main.page-typing');
    const page = location.hash.slice(1) || 'typing';
    if (typing && page === 'typing') typing.hidden = dialogOpen;
    const descriptor = document.querySelector<HTMLElement>('.header-descriptor');
    if (descriptor && page === 'typing') descriptor.textContent = dialogOpen
      ? mode === 'choose' ? 'Select Communication Mode' : 'Camera & Calibration'
      : 'Eye-Gaze Communication';
  }, [dialogOpen, mode, phase]);

  useEffect(() => {
    if (mode !== 'simulation') return;
    simulationRef.current = true;
    let raf = 0;
    const move = (event: PointerEvent) => {
      if (event.pointerType === 'mouse') simPointer.current = [event.clientX, event.clientY];
    };
    const leave = () => { simPointer.current = null; dwellRef.current.cancel(); };
    const tick = () => {
      if (simulationRef.current && simPointer.current && !dialogOpenRef.current) {
        dwellRef.current.focus(simPointer.current[0], simPointer.current[1], performance.now());
      } else dwellRef.current.cancel();
      raf = requestAnimationFrame(tick);
    };
    addEventListener('pointermove', move);
    document.addEventListener('pointerleave', leave);
    raf = requestAnimationFrame(tick);
    return () => { simulationRef.current = false; cancelAnimationFrame(raf); removeEventListener('pointermove', move); document.removeEventListener('pointerleave', leave); dwellRef.current.reset(); };
  }, [mode]);

  const actionMount = document.getElementById('eye-tracking-actions');
  const active = phase === 'tracking';
  const cameraActive = !!streamRef.current && phase !== 'off';
  const targetStage = phase === 'calibration' || phase === 'validation';
  const points = phase === 'validation' ? VALIDATION_POINTS : CALIBRATION_POINTS;
  return <>
    {actionMount && createPortal(<div className="gaze-header-actions">
      <span className={`gaze-header-status ${active ? 'online' : ''}`}>{active ? '● Live gaze' : mode === 'simulation' ? '◉ Simulation (mouse)' : cameraActive ? '◉ Camera on' : '○ Select mode'}</span>
      <button type="button" className="small-toggle" onClick={() => {if (mode === 'simulation') setMode('choose');setDialogOpen(true);}}>{mode === 'simulation' ? 'Change Mode' : phase === 'off' ? 'Choose Mode' : active ? 'Tracking Controls' : 'Calibration'}</button>
    </div>, actionMount)}
    <div className="gaze-pointer" ref={pointerRef} aria-hidden="true" />
    {createPortal(<main className={`gaze-standalone-page ${!dialogOpen ? 'gaze-standalone-hidden' : ''} ${targetStage && dialogOpen ? 'gaze-standalone-calibrating' : ''}`} aria-label="Dwell Eye mode selection and calibration">
      <div className={`gaze-page-surface ${targetStage && dialogOpen ? 'gaze-page-calibration-surface' : ''}`}>
        {!targetStage && <div className="gaze-modal-heading">
          <div><div className="gaze-eyebrow">DWELL EYE · ACCESSIBLE COMMUNICATION</div><h2>{mode === 'choose' ? 'Choose how you want to type' : mode === 'simulation' ? 'Simulation Mode' : phase === 'off' ? 'Camera & Tracking Setup' : phase === 'result' ? 'Calibration Result' : 'Face Position & Calibration'}</h2></div>
          <div className="gaze-page-head-actions">
            {mode === 'camera' && <button type="button" className="gaze-page-back" onClick={() => {stop();setMode('choose');setDialogOpen(true);}}>← Change Mode</button>}
            <button type="button" className="gaze-page-back" onClick={() => {stop();setMode('choose'); window.dispatchEvent(new Event('eyetalk:show-home'));}}>Home</button>
          </div>
        </div>}
        {targetStage && <div className="gaze-target-header">
          <div><strong>{phase === 'calibration' ? 'Nine-Point Gaze Calibration' : 'Independent Gaze Validation'}</strong><p>Look at the highlighted point. Keep your head comfortably steady.</p></div>
          <span>{pointIndex + 1} / {points.length} · {pointProgress}%</span>
          <button type="button" onClick={resetCalibration}>Cancel</button>
        </div>}
        {targetStage && pointIndex < points.length && <div className="gaze-target-layer" aria-hidden="true">
          {points.map(([x, y], i) => <div key={i} className={`gaze-target ${i === pointIndex ? 'active' : i < pointIndex ? 'done' : ''}`}
            style={{left: `${x * 100}%`, top: `${y * 100}%`, ['--point-progress' as string]: `${pointProgress}%`}}>{i === pointIndex && <div className="gaze-target-inner" />}</div>)}
        </div>}
        <div className={`gaze-modal-body ${mode === 'choose' ? 'gaze-choices-layout' : ''} ${targetStage ? 'gaze-body-calibrating' : ''}`}>
          <section style={{display: mode === 'camera' ? undefined : 'none'}} className={`gaze-camera-card ${targetStage ? 'gaze-camera-floating' : ''}`}>
            <div className="gaze-video-area">
              <video ref={videoRef} autoPlay muted playsInline aria-label="Live mirrored webcam view" />
              <canvas ref={canvasRef} aria-hidden="true" />
              <div className={`gaze-face-guide ${ready ? 'ready' : ''}`} aria-hidden="true" />
              {!cameraActive && <div className="gaze-video-placeholder">◎<span>Camera is off</span></div>}
            </div>
            <div className="gaze-camera-caption"><span className={`gaze-status-light ${ready ? 'green' : ''}`}/> {instruction}</div>
            {!targetStage && cameraActive && <div className="gaze-stability-meter"><div style={{width: `${stablePercent}%`}}/></div>}
          </section>
          {!targetStage && <section className="gaze-setup-actions">
            {mode === 'choose' && <div className="eyetalk-mode-choices">
              <p className="gaze-choice-intro">Choose an input method to continue. Both open the same multilingual Dwell Eye keyboard; only real eye gaze needs a camera and calibration.</p>
              <div className="gaze-mode-grid">
                <button type="button" className="gaze-mode-card" onClick={() => {setMode('simulation');setDialogOpen(false);setError('');openKeyboard();}}>
                  <span className="gaze-mode-icon" aria-hidden="true">⌖</span>
                  <span className="gaze-mode-kicker">OPTION 01 · NO SETUP REQUIRED</span>
                  <strong>Simulation Mode</strong>
                  <span>Enter the Dwell Eye keyboard immediately. Select letters with your mouse or hold the cursor over a key to simulate dwell time.</span>
                  <span className="gaze-mode-cta">Start Simulation <span aria-hidden="true">→</span></span>
                </button>
                <button type="button" className="gaze-mode-card" onClick={() => {setMode('camera');setError('');}}>
                  <span className="gaze-mode-icon" aria-hidden="true">◎</span>
                  <span className="gaze-mode-kicker">OPTION 02 · LIVE CAMERA</span>
                  <strong>Real Eye-Gaze Mode</strong>
                  <span>Grant webcam permission, detect face landmarks with MediaPipe, connect to FastAPI, and validate nine-point calibration.</span>
                  <span className="gaze-mode-cta">Open Calibration Setup <span aria-hidden="true">→</span></span>
                </button>
              </div>
            </div>}
            {mode === 'simulation' && <div className="eyetalk-mode-choices"><p><b>Simulation active.</b> Click any keyboard key normally, or hover over it for the dwell time (0.5–3.0 seconds). No webcam, MediaPipe, or backend is needed.</p><button className="gaze-primary" onClick={() => {setDialogOpen(false);openKeyboard();}}>Return to Keyboard</button><button className="gaze-secondary" onClick={() => {dwellRef.current.reset();setMode('choose');}}>Change Mode</button></div>}
            <div style={{display: mode === 'camera' ? undefined : 'none'}} className="gaze-connection-summary"><span>Webcam: {cameraActive ? 'Connected' : 'Off'}</span><span>MediaPipe: {landmarkerRef.current ? 'Running' : 'Not started'}</span><span>Backend: {connectionReady ? 'Connected' : 'Disconnected'}</span></div>
            {mode === 'camera' && error && <p className="gaze-error" role="alert">{error}</p>}
            {mode === 'camera' && phase === 'off' && <>
              <p>Dwell Eye needs your permission to access your webcam. Video stays in this browser. Only numerical eye features and six face reference points are sent to your local FastAPI service for calibration.</p>
              <label className="gaze-consent"><input type="checkbox" checked={consent} onChange={e => setConsent(e.target.checked)}/> I consent to local numerical face/eye tracking during this session.</label>
              <button type="button" className="gaze-primary" onClick={start}>Start Camera & Face Detection</button>
            </>}
            {mode === 'camera' && phase === 'starting' && <p>Requesting camera permission and initializing real face landmarks…</p>}
            {mode === 'camera' && (phase === 'setup' || phase === 'lost' || phase === 'paused') && <>
              <p>{phase === 'lost' ? 'Tracking was lost. Recenter your face or stop and retry.' : phase === 'paused' ? 'Tracking is paused. You can resume when your face is aligned.' : 'Position your face inside the guide. The guide turns green after stable positioning.'}</p>
              <div className="gaze-actions-row">
                <button type="button" className="gaze-primary" disabled={!ready || !connectionReady} onClick={phase === 'paused' && validationInfo?.passed ? () => {changePhase('tracking');setDialogOpen(false);clearGaze();openKeyboard();} : beginCalibration}>{phase === 'paused' && validationInfo?.passed ? 'Resume Tracking' : 'Start Nine-Point Calibration'}</button>
                <button type="button" className="gaze-secondary" onClick={() => {stop();setMode('choose');setDialogOpen(true);}}>Stop Camera</button>
              </div>
              <label className="gaze-consent"><input type="checkbox" checked={assisted} onChange={e => {setAssisted(e.target.checked); overrideAlignment.current=e.target.checked; stabilityStart.current=0;}}/> Caregiver-assisted alignment (relaxed positioning, lower expected accuracy)</label>
            </>}
            {mode === 'camera' && phase === 'fitting' && <p>Computing numerical gaze mapping or independent validation. This is not a simulated success screen.</p>}
            {mode === 'camera' && phase === 'result' && <>
              <h3>{validationInfo?.passed ? 'Calibration Successful' : 'Calibration Needs Improvement'}</h3>
              {validationInfo && <p>Separate validation mean screen error: <b>{(validationInfo.mean*100).toFixed(1)}%</b> in normalized x/y screen coordinates; maximum <b>{(validationInfo.max*100).toFixed(1)}%</b>. Thresholds: mean ≤ 18%, maximum ≤ 27%. These are prototype thresholds, not a guarantee of reliable assistive use.</p>}
              <div className="gaze-actions-row">
                {validationInfo?.passed && <button type="button" className="gaze-primary" onClick={startTyping}>Start Gaze Typing</button>}
                <button type="button" className="gaze-secondary" onClick={resetCalibration}>Recalibrate</button>
                <button type="button" className="gaze-secondary" onClick={() => {stop();setMode('choose');setDialogOpen(true);}}>Stop</button>
              </div>
            </>}
            {mode === 'camera' && phase === 'tracking' && <>
              <p>Validated gaze estimation is active. Focus a key and hold for the configured dwell time. Click or mouse selection remains available.</p>
              <div className="gaze-actions-row"><button className="gaze-primary" onClick={() => {setDialogOpen(false);openKeyboard();}}>Return to Keyboard</button><button className="gaze-secondary" onClick={() => {clearGaze();changePhase('paused');}}>Pause</button><button className="gaze-secondary" onClick={resetCalibration}>Recalibrate</button><button className="gaze-secondary" onClick={() => {stop();setMode('choose');setDialogOpen(true);}}>Stop</button></div>
            </>}
            <div style={{display: mode === 'camera' ? undefined : 'none'}} className="gaze-preferences">
              <label><input type="checkbox" checked={showLandmarks} onChange={e=>setShowLandmarks(e.target.checked)}/> Show detected landmarks</label>
              <label><input type="checkbox" checked={showGazePointer} onChange={e=>setShowGazePointer(e.target.checked)}/> Show gaze cursor</label>
              <label><input type="checkbox" checked={showMiniPreview} onChange={e=>setShowMiniPreview(e.target.checked)}/> Show mini camera after setup</label>
            </div>
            <div style={{display: mode === 'camera' ? undefined : 'none'}} className="gaze-footnote">Calibration v{backendVersion} · No camera frames, composed text, or audio are sent to FastAPI. Head position estimates are approximate.</div>
          </section>}
        </div>
      </div>
    </main>, document.querySelector('.app-main')!)}
    {showMiniPreview && active && !dialogOpen && <div className="gaze-mini-indicator">● Camera active · Press Tracking Controls to view</div>}
  </>;
}
