"""Dwell Eye prototype numerical tracking service. Run: uvicorn main:app --port 8000.

Video and messages never reach this server. Only per-frame numerical features
and six 2D face reference points are accepted over a trusted local WebSocket.
"""
from __future__ import annotations

import json
import math
import time
from dataclasses import dataclass, field
from typing import Optional

import cv2
import numpy as np
from fastapi import FastAPI, WebSocket, WebSocketDisconnect
from fastapi.responses import JSONResponse

from calibration import CalibrationError, CalibrationModel, fit_gaze, validate_gaze

app = FastAPI(title="Dwell Eye Local Gaze Backend", version="0.1.0")

# Landmark order: nose(1), chin(152), left eye(33), right eye(263),
# left mouth(61), right mouth(291). This coarse generic model is NOT a
# personalized anatomical measurement and is used for pose guidance only.
FACE_MODEL = np.array([
    (0, 0, 0), (0, -63, -12), (-43, 32, -26), (43, 32, -26),
    (-28, -29, -22), (28, -29, -22)
], dtype=np.float64)


def estimate_head_pose(points: list, width: int, height: int) -> Optional[dict]:
    try:
        arr = np.array(points, dtype=np.float64)
        if arr.shape != (6, 2) or not np.isfinite(arr).all() or np.any((arr < 0) | (arr > 1)):
            return None
        pixels = arr * [width, height]
        focal = float(max(width, height))
        intrinsics = np.array([[focal, 0, width / 2], [0, focal, height / 2], [0, 0, 1]], dtype=np.float64)
        success, rotation, _ = cv2.solvePnP(FACE_MODEL, pixels, intrinsics,
                                             np.zeros((4, 1)), flags=cv2.SOLVEPNP_ITERATIVE)
        if not success:
            return None
        rotation_matrix, _ = cv2.Rodrigues(rotation)
        euler = cv2.RQDecomp3x3(rotation_matrix)[0]
        if not all(math.isfinite(a) for a in euler):
            return None
        # This generic 3D model faces toward the camera with a nominal
        # 180-degree X rotation in OpenCV image coordinates. Convert to
        # deviation from frontal instead of showing ~180° for a straight face.
        frontal_pitch = ((float(euler[0]) % 360.0) - 180.0)
        return {"pitch": round(frontal_pitch, 1),
                "yaw": round(float(euler[1]), 1), "roll": round(float(euler[2]), 1)}
    except (cv2.error, ValueError, TypeError, IndexError):
        return None


@dataclass
class State:
    session_id: str = ""
    initialized: bool = False
    last_seq: int = -1
    last_timestamp_ms: float = 0
    video_width: int = 640
    video_height: int = 480
    viewport_width: int = 0
    viewport_height: int = 0
    calibration_version: int = 0
    model: Optional[CalibrationModel] = None
    ema: Optional[np.ndarray] = None
    ema_time_ms: float = 0
    last_frame_at: float = field(default_factory=time.monotonic)


def _valid_numbers(seq: object, timestamp: object) -> bool:
    return type(seq) is int and seq >= 0 and isinstance(timestamp, (int, float)) and math.isfinite(timestamp) and timestamp >= 0


@app.get("/health")
def health():
    return {"status": "ok", "service": "dwell-eye-numerical-tracking", "raw_frames_accepted": False}


@app.websocket("/ws/tracking")
async def tracking(websocket: WebSocket):
    origin = websocket.headers.get("origin", "")
    if origin and not (origin.startswith("http://localhost:") or origin.startswith("http://127.0.0.1:")):
        await websocket.close(code=1008)
        return
    await websocket.accept()
    state = State()
    try:
        while True:
            data = await websocket.receive_json()
            if not isinstance(data, dict):
                await websocket.send_json({"type": "error", "reason": "Expected a JSON object"})
                continue
            kind = data.get("type")
            seq, timestamp = data.get("seq"), data.get("timestamp_ms")
            if not _valid_numbers(seq, timestamp):
                await websocket.send_json({"type": "error", "reason": "Invalid sequence or timestamp"})
                continue
            if seq <= state.last_seq:
                continue  # Out-of-order response is never allowed to change application state.
            state.last_seq, state.last_timestamp_ms = seq, float(timestamp)
            if kind == "init":
                if data.get("consent") is not True or not isinstance(data.get("session_id"), str) or not data["session_id"]:
                    await websocket.send_json({"type": "error", "reason": "Explicit consent and session id are required", "seq": seq})
                    continue
                viewport = data.get("viewport", {})
                width, height = viewport.get("width"), viewport.get("height")
                if type(width) is not int or type(height) is not int or not (320 <= width <= 10000 and 240 <= height <= 10000):
                    await websocket.send_json({"type": "error", "reason": "Invalid viewport", "seq": seq})
                    continue
                state = State(session_id=data["session_id"], initialized=True, last_seq=seq,
                              viewport_width=width, viewport_height=height)
                await websocket.send_json({"type": "session_ready", "session_id": state.session_id, "seq": seq})
                continue
            if not state.initialized or data.get("session_id") != state.session_id:
                await websocket.send_json({"type": "error", "reason": "Session not initialized", "seq": seq})
                continue
            try:
                if kind == "frame":
                    eye = np.asarray(data.get("feature"), dtype=np.float64)
                    if eye.shape != (2,) or not np.isfinite(eye).all() or np.any((eye < -1) | (eye > 2)):
                        raise CalibrationError("Invalid eye features")
                    w, h = data.get("video_width"), data.get("video_height")
                    if type(w) is not int or type(h) is not int or not (160 <= w <= 4096 and 120 <= h <= 2160):
                        raise CalibrationError("Invalid camera resolution")
                    pose = estimate_head_pose(data.get("pose_points"), w, h)
                    gaze = None
                    if state.model and state.model.accepted and data.get("calibration_version") == state.calibration_version:
                        prediction = state.model.predict(eye)[0]
                        if np.isfinite(prediction).all():
                            # Keep estimates on-screen without claiming sub-pixel accuracy.
                            prediction = np.clip(prediction, 0, 1)
                            if state.ema is None or timestamp - state.ema_time_ms > 550:
                                state.ema = prediction
                            else:
                                state.ema = 0.32 * prediction + 0.68 * state.ema
                            state.ema_time_ms = float(timestamp)
                            gaze = [round(float(a), 5) for a in state.ema]
                    await websocket.send_json({"type": "tracking", "seq": seq, "timestamp_ms": timestamp,
                                               "session_id": state.session_id, "pose": pose, "gaze": gaze,
                                               "calibration_version": state.calibration_version,
                                               "valid": pose is not None})
                elif kind == "fit":
                    state.calibration_version += 1
                    state.model = fit_gaze(data.get("samples", []), state.calibration_version)
                    state.ema = None
                    await websocket.send_json({"type": "fit_result", "seq": seq, "session_id": state.session_id,
                                               "calibration_version": state.calibration_version,
                                               "train_rmse": round(state.model.train_rmse, 4),
                                               "condition": round(state.model.condition, 2),
                                               "model_method": state.model.method,
                                               "cv_rmse": round(state.model.cv_rmse, 4),
                                               "requires_validation": True})
                elif kind == "validate":
                    if not state.model:
                        raise CalibrationError("Fit calibration before validation")
                    result = validate_gaze(state.model, data.get("samples", []),
                                           viewport=(state.viewport_width, state.viewport_height))
                    state.ema = None
                    await websocket.send_json({"type": "validation_result", "seq": seq, "session_id": state.session_id,
                                               "calibration_version": state.calibration_version, **result})
                elif kind == "reset":
                    state.model = None
                    state.ema = None
                    state.calibration_version += 1
                    await websocket.send_json({"type": "reset_ok", "seq": seq,
                                               "session_id": state.session_id, "calibration_version": state.calibration_version})
                else:
                    raise CalibrationError("Unknown message type")
            except (CalibrationError, TypeError, ValueError) as exc:
                await websocket.send_json({"type": "error", "seq": seq, "session_id": state.session_id,
                                           "reason": str(exc), "operation": kind})
    except WebSocketDisconnect:
        return
    except (json.JSONDecodeError, RuntimeError):
        await websocket.close(code=1003)
