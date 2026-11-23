"""Numerical gaze calibration for one volatile in-memory session.
The model maps normalized eye features to normalized viewport coordinates.
No camera images, text messages, or identifiable profiles are stored.
"""
from __future__ import annotations

from dataclasses import dataclass
import numpy as np


class CalibrationError(ValueError):
    pass


def _features(values: np.ndarray, *, center: np.ndarray, spread: np.ndarray) -> np.ndarray:
    standardized = (values - center) / spread
    u, v = standardized[:, 0], standardized[:, 1]
    return np.column_stack((np.ones(len(values)), u, v, u * v, u * u, v * v))


@dataclass
class CalibrationModel:
    weights: np.ndarray
    center: np.ndarray
    spread: np.ndarray
    train_rmse: float
    condition: float
    version: int
    accepted: bool = False

    def predict(self, eye: list[float] | np.ndarray) -> np.ndarray:
        x = np.asarray(eye, dtype=np.float64).reshape(-1, 2)
        if not np.isfinite(x).all():
            raise CalibrationError("Non-finite gaze features")
        result = _features(x, center=self.center, spread=self.spread) @ self.weights
        return result


def fit_gaze(samples: list[dict], version: int) -> CalibrationModel:
    if len(samples) < 9:
        raise CalibrationError("Collect all nine calibration points before fitting")
    try:
        eyes = np.array([s["feature"] for s in samples], dtype=np.float64)
        targets = np.array([s["target"] for s in samples], dtype=np.float64)
    except (TypeError, ValueError, KeyError) as exc:
        raise CalibrationError("Invalid calibration samples") from exc
    if eyes.shape != (len(samples), 2) or targets.shape != (len(samples), 2):
        raise CalibrationError("Each sample must contain 2 eye features and 2 target coordinates")
    if not np.isfinite(eyes).all() or not np.isfinite(targets).all():
        raise CalibrationError("Invalid non-finite calibration sample")
    if np.any((targets < 0) | (targets > 1)):
        raise CalibrationError("Targets must be normalized to the viewport")
    if len({(round(float(t[0]), 3), round(float(t[1]), 3)) for t in targets}) < 9:
        raise CalibrationError("Calibration needs nine distinct screen positions")
    center = eyes.mean(axis=0)
    spread = eyes.std(axis=0)
    if np.any(spread < 1e-4):
        raise CalibrationError("Insufficient eye movement variation; please recalibrate")
    phi = _features(eyes, center=center, spread=spread)
    coefficients, _, rank, singular_values = np.linalg.lstsq(phi, targets, rcond=None)
    condition = float(singular_values[0] / max(singular_values[-1], 1e-15))
    if rank != 6 or condition > 1e6:
        raise CalibrationError("Unstable calibration fit; vary your gaze more and retry")
    rmse = float(np.sqrt(np.mean(np.sum((phi @ coefficients - targets) ** 2, axis=1))))
    return CalibrationModel(coefficients, center, spread, rmse, condition, version)


def validate_gaze(model: CalibrationModel, samples: list[dict], mean_limit=0.18, max_limit=0.27) -> dict:
    if len(samples) < 3:
        raise CalibrationError("At least three separate validation targets are required")
    eyes = np.asarray([s.get("feature") for s in samples], dtype=np.float64)
    targets = np.asarray([s.get("target") for s in samples], dtype=np.float64)
    if eyes.shape != (len(samples), 2) or targets.shape != (len(samples), 2):
        raise CalibrationError("Invalid validation sample dimensions")
    if not np.isfinite(eyes).all() or not np.isfinite(targets).all() or np.any((targets < 0) | (targets > 1)):
        raise CalibrationError("Validation data must be finite normalized coordinates")
    pred = model.predict(eyes)
    errors = np.linalg.norm(pred - targets, axis=1)
    mean_err, max_err = float(errors.mean()), float(errors.max())
    passed = mean_err <= mean_limit and max_err <= max_limit
    model.accepted = passed
    return {"passed": passed, "mean_error": round(mean_err, 4), "max_error": round(max_err, 4),
            "mean_limit": mean_limit, "max_limit": max_limit, "point_errors": [round(float(e), 4) for e in errors]}
