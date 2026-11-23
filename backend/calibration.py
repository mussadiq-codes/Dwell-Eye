"""Robust, personalized webcam gaze calibration (volatile session only).

Fit several *regularized* mappings and select by leave-one-target-out error.
The fitted model remains untrusted until distinct validation points pass.
Only numerical features are accepted; no video or typed text is persisted.

Methods are informed by classical webcam regression/calibration literature;
this implementation is original and deliberately small for CPU-only laptops.
"""
from __future__ import annotations

from dataclasses import dataclass
import numpy as np


class CalibrationError(ValueError):
    pass


BASIS = {"affine": 3, "bilinear": 4, "quadratic": 6}
RIDGES = (0.002, 0.02, 0.12)


def _features(values: np.ndarray, *, center: np.ndarray, spread: np.ndarray,
              method: str = "quadratic") -> np.ndarray:
    scaled = (values - center) / spread
    u, v = scaled[:, 0], scaled[:, 1]
    terms = [np.ones(len(values)), u, v]
    if method in ("bilinear", "quadratic"):
        terms.append(u * v)
    if method == "quadratic":
        terms.extend((u * u, v * v))
    return np.column_stack(terms)


def _ridge(x: np.ndarray, y: np.ndarray, lam: float, weights: np.ndarray | None = None) -> np.ndarray:
    # The constant column is intentionally not penalized.
    reg = np.eye(x.shape[1], dtype=float) * lam
    reg[0, 0] = 0.0
    if weights is None:
        lhs, rhs = x.T @ x + reg, x.T @ y
    else:
        lhs, rhs = x.T @ (x * weights[:, None]) + reg, x.T @ (y * weights[:, None])
    return np.linalg.solve(lhs + 1e-9 * np.eye(x.shape[1]), rhs)


def _parse(samples: list[dict], minimum: int, label: str) -> tuple[np.ndarray, np.ndarray]:
    if not isinstance(samples, list) or len(samples) < minimum:
        raise CalibrationError(f"Collect at least {minimum} {label} points")
    try:
        eye = np.asarray([sample["feature"] for sample in samples], dtype=np.float64)
        target = np.asarray([sample["target"] for sample in samples], dtype=np.float64)
    except (TypeError, ValueError, KeyError) as exc:
        raise CalibrationError(f"Invalid {label} samples") from exc
    if eye.shape != (len(samples), 2) or target.shape != (len(samples), 2):
        raise CalibrationError("Each point must have two eye features and two screen coordinates")
    if not np.isfinite(eye).all() or not np.isfinite(target).all():
        raise CalibrationError("Non-finite numerical samples")
    if np.any((target < 0) | (target > 1)):
        raise CalibrationError("Screen targets must be normalized between 0 and 1")
    return eye, target


@dataclass
class CalibrationModel:
    weights: np.ndarray
    center: np.ndarray
    spread: np.ndarray
    train_rmse: float
    condition: float
    version: int
    method: str = "quadratic"
    cv_rmse: float = 0.0
    ridge_alpha: float = 0.02
    accepted: bool = False

    def predict(self, eye: list[float] | np.ndarray) -> np.ndarray:
        x = np.asarray(eye, dtype=np.float64).reshape(-1, 2)
        if not np.isfinite(x).all():
            raise CalibrationError("Non-finite gaze features")
        return _features(x, center=self.center, spread=self.spread, method=self.method) @ self.weights


def fit_gaze(samples: list[dict], version: int) -> CalibrationModel:
    eyes, targets = _parse(samples, 9, "calibration")
    if len({tuple(np.round(t, 3)) for t in targets}) < 9:
        raise CalibrationError("Calibration requires nine distinct screen targets")
    center = np.median(eyes, axis=0)
    raw_spread = eyes.std(axis=0)
    # If vertical or horizontal eye features never change, the training
    # screen positions cannot be meaningfully distinguished.
    if np.any(raw_spread < 0.002):
        raise CalibrationError("Eye features changed too little across the screen. Keep both eyes visible, follow each dot and retry.")
    spread = np.maximum(raw_spread, 0.005)
    best: tuple[float, int, str, float, np.ndarray] | None = None
    for method, complexity in BASIS.items():
        design = _features(eyes, center=center, spread=spread, method=method)
        for alpha in RIDGES:
            errors = []
            for held in range(len(eyes)):
                mask = np.arange(len(eyes)) != held
                coeff = _ridge(design[mask], targets[mask], alpha)
                guess = design[held] @ coeff
                errors.append(float(np.linalg.norm(guess - targets[held])))
            errors_array = np.asarray(errors)
            # Robust validation of generalization, with a modest complexity
            # penalty to favor stable simpler mappings on small datasets.
            score = float(np.mean(errors_array) + 0.004 * (complexity - 3))
            if best is None or score < best[0]:
                best = (score, complexity, method, alpha, errors_array)
    assert best is not None
    _, _, method, alpha, cv_errors = best
    design = _features(eyes, center=center, spread=spread, method=method)
    # Huber-like iterative downweighting protects against an occasional
    # mismatched point; validation still decides if predictions are usable.
    weights = np.ones(len(eyes))
    for _ in range(3):
        coeff = _ridge(design, targets, alpha, weights)
        residual = np.linalg.norm(design @ coeff - targets, axis=1)
        robust_scale = max(0.015, float(np.median(residual)) * 1.8)
        weights = np.maximum(0.3, np.minimum(1.0, robust_scale / np.maximum(residual, 1e-8)))
    coeff = _ridge(design, targets, alpha, weights)
    rmse = float(np.sqrt(np.mean(np.sum((design @ coeff - targets)**2, axis=1))))
    matrix = design.T @ (design * weights[:, None]) + np.diag([0.0] + [alpha] * (design.shape[1]-1))
    condition = float(np.linalg.cond(matrix + 1e-9 * np.eye(matrix.shape[0])))
    return CalibrationModel(coeff, center, spread, rmse, condition, version,
                            method=method, cv_rmse=float(np.sqrt(np.mean(cv_errors**2))),
                            ridge_alpha=alpha)


def validate_gaze(model: CalibrationModel, samples: list[dict], mean_limit=0.18,
                  max_limit=0.27, viewport: tuple[int, int] | None = None) -> dict:
    eyes, targets = _parse(samples, 3, "separate validation")
    if len({tuple(np.round(t, 3)) for t in targets}) < 3:
        raise CalibrationError("Validation requires distinct target positions")
    prediction = model.predict(eyes)
    errors = np.linalg.norm(prediction - targets, axis=1)
    mean_err, max_err = float(errors.mean()), float(errors.max())
    passed = bool(mean_err <= mean_limit and max_err <= max_limit)
    model.accepted = passed
    results = {"passed": passed,
               "mean_error": round(mean_err, 4), "max_error": round(max_err, 4),
               "mean_limit": mean_limit, "max_limit": max_limit,
               "point_errors": [round(float(e), 4) for e in errors],
               "predicted": [[round(float(x), 4) for x in row] for row in prediction],
               "model_method": model.method,
               "recommendation": ("Independent validation passed. Verify key selection before relying on live gaze."
                                  if passed else "Look directly at each validation dot; if errors remain high, retry nine-point calibration in steady lighting.")}
    if viewport:
        scaled = (prediction - targets) * np.asarray(viewport)
        pixel_errors = np.linalg.norm(scaled, axis=1)
        results.update(mean_error_px=round(float(pixel_errors.mean()), 1),
                       max_error_px=round(float(pixel_errors.max()), 1),
                       point_errors_px=[round(float(e), 1) for e in pixel_errors])
    return results
