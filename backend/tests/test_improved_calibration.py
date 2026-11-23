"""Synthetic numerical fixtures only; these do not establish real-camera accuracy."""
import sys
from pathlib import Path
import numpy as np
import pytest
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from calibration import fit_gaze, validate_gaze, CalibrationError


def mapped(x, y):
    return [.43 + .14 * (x - .5) + .012 * (y - .5), .028 + .08 * (y - .5) + .01 * (x - .5)]


def samples(seed=8, noise=.002):
    rng = np.random.default_rng(seed)
    return [{'target': [x, y], 'feature': (np.array(mapped(x, y)) + rng.normal(0, noise, 2)).tolist()}
            for y in (.25, .5, .75) for x in (.13, .5, .87)]


def independent():
    return [{'target': [x,y], 'feature': mapped(x,y)}
            for x,y in ((.28,.39),(.72,.64),(.5,.69))]


def test_model_selects_stable_regularized_candidate():
    model = fit_gaze(samples(), version=10)
    assert model.method in ('affine', 'bilinear', 'quadratic')
    assert model.cv_rmse > 0 and np.isfinite(model.weights).all()
    assert model.version == 10 and not model.accepted
    result = validate_gaze(model, independent(), viewport=(1366,768))
    assert result['passed']
    assert result['mean_error_px'] >= 0
    assert len(result['point_errors']) == 3 and len(result['point_errors_px']) == 3
    assert result['model_method'] == model.method and model.accepted


def test_corrupted_validation_still_fails_no_fake_success():
    model = fit_gaze(samples(), version=1)
    good = independent()
    validate_gaze(model, good)
    assert model.accepted
    bad = [{'target': [x,y], 'feature': mapped(.50,.50)} for x,y in ((.1,.1),(.9,.9),(.1,.9))]
    result = validate_gaze(model, bad)
    assert result['passed'] is False and not model.accepted
    assert result['mean_error'] > result['mean_limit']


def test_vertical_motion_is_required():
    flat = samples()
    for row in flat:
        row['feature'][1] = .02
    with pytest.raises(CalibrationError, match='changed too little'):
        fit_gaze(flat, 1)


def test_duplicate_validation_points_disallowed():
    model = fit_gaze(samples(), 1)
    point = independent()[0]
    with pytest.raises(CalibrationError, match='distinct'):
        validate_gaze(model, [point, point, point])
