import sys
from pathlib import Path

import numpy as np
import pytest
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from calibration import fit_gaze, validate_gaze, CalibrationError
from main import estimate_head_pose, app
from fastapi.testclient import TestClient


def fake_samples():
    # Only used as synthetic unit-test fixtures, never as UI/camera calibration data.
    positions = [(x, y) for y in (0.17, 0.5, 0.83) for x in (0.15, 0.5, 0.85)]
    return [{"feature": [0.35 + 0.15 * x, 0.4 + 0.13 * y], "target": [x, y]} for x, y in positions]


def test_fit_and_separate_validation():
    model = fit_gaze(fake_samples(), version=1)
    assert not model.accepted
    validation = [{"feature": [0.35 + 0.15*x, 0.4 + 0.13*y], "target": [x, y]}
                  for x, y in ((0.27, 0.37), (0.7, 0.62), (0.51, 0.48))]
    result = validate_gaze(model, validation)
    assert result["passed"] and model.accepted
    assert result["mean_error"] < 0.01


def test_bad_samples_rejected():
    with pytest.raises(CalibrationError):
        fit_gaze(fake_samples()[:6], 1)
    with pytest.raises(CalibrationError):
        fit_gaze([{"feature": [0.5, 0.5], "target": s["target"]} for s in fake_samples()], 1)


def test_validation_does_not_fake_success():
    model = fit_gaze(fake_samples(), version=1)
    fake = [{"feature": [0.45, 0.47], "target": [x, y]} for x, y in ((0.1, 0.1), (0.9, 0.9), (0.1, 0.9))]
    assert not validate_gaze(model, fake)["passed"]
    assert not model.accepted


def test_pose_bad_input_is_rejected():
    assert estimate_head_pose([[0.1, 0.2]], 640, 480) is None


def test_pose_frontal_geometry_is_near_zero():
    approx_frontal = [[.5,.46],[.5,.79],[.38,.39],[.62,.39],[.43,.63],[.57,.63]]
    angles = estimate_head_pose(approx_frontal, 640, 480)
    assert angles is not None
    assert abs(angles["pitch"]) < 30
    assert abs(angles["yaw"]) < 30


def test_websocket_requires_consent_and_blocks_unsolicited_calibration():
    with TestClient(app) as client:
        assert client.get('/health').json()["raw_frames_accepted"] is False
        with client.websocket_connect('/ws/tracking') as ws:
            ws.send_json({"type":"init","seq":1,"timestamp_ms":1000,"consent":False,"session_id":"test","viewport":{"width":1366,"height":768}})
            assert ws.receive_json()["type"] == "error"
            ws.send_json({"type":"init","seq":2,"timestamp_ms":1001,"consent":True,"session_id":"test","viewport":{"width":1366,"height":768}})
            assert ws.receive_json()["type"] == "session_ready"
            ws.send_json({"type":"frame","seq":3,"timestamp_ms":1002,"session_id":"test","feature":[0.5, 0.5],"video_width":640,"video_height":480,"pose_points":[]})
            msg = ws.receive_json()
            assert msg["type"] == 'tracking' and msg['gaze'] is None


def test_full_websocket_fit_validate_and_live_tracking_contract():
    with TestClient(app) as client:
        with client.websocket_connect('/ws/tracking') as ws:
            session = 'synthetic-test-session'
            def send(sequence, kind, **data):
                ws.send_json(dict(type=kind, seq=sequence, session_id=session, timestamp_ms=sequence * 100,
                                  **data))
                return ws.receive_json()
            assert send(1, 'init', consent=True, viewport={'width': 1366, 'height': 768})['type'] == 'session_ready'
            result = send(2, 'fit', samples=fake_samples())
            assert result['type'] == 'fit_result'
            version = result['calibration_version']
            validation = [{'feature': [0.35 + 0.15*x, 0.4 + 0.13*y], 'target': [x,y]}
                          for x,y in ((.27,.37),(.70,.62),(.51,.48))]
            outcome = send(3, 'validate', samples=validation)
            assert outcome['type'] == 'validation_result' and outcome['passed']
            face = [[.5,.46],[.5,.79],[.38,.39],[.62,.39],[.43,.63],[.57,.63]]
            gaze_msg = send(4, 'frame', feature=[.35+.15*.5,.4+.13*.5], video_width=640, video_height=480,
                            pose_points=face, calibration_version=version)
            assert gaze_msg['type'] == 'tracking' and gaze_msg['valid']
            assert gaze_msg['gaze'] is not None
            assert all(0 <= x <= 1 for x in gaze_msg['gaze'])
            ws.send_json(dict(type='reset', seq=4, session_id=session, timestamp_ms=500))
            # Duplicate seq is silently discarded; next fresh sequence receives a reply.
            assert send(5, 'reset')['type'] == 'reset_ok'
            no_gaze = send(6, 'frame', feature=[.4,.5], video_width=640, video_height=480,
                           pose_points=face, calibration_version=version)
            assert no_gaze['gaze'] is None
