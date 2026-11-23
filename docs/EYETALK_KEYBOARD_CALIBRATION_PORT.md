# Dwell Eye: keyboard and calibration import

Source: supplied EyeTalk FYP v0.6.3. Dwell Eye branding, website sections, navigation, marketing assets, and non-keyboard modules remain unchanged.

## Keyboard
- 4-column grid; three quick phrases; single bottom composer and Speak button
- English: 6 groups; Urdu: 8 groups; Sindhi: 8 groups; no duplicate letters
- Center keys span empty cells for groups of 1–5 characters
- Preserves Dwell Eye optional full-keyboard toggle, local phrase editing, speech, and keyboard settings
- Dwell time now resides in Settings. Open offline-typing-preview.html for a manual preview without the backend.

## Calibration
- Iris projected into eye-corner coordinates with blinking rejection
- Nine targets (settling 530 ms; 16 samples per target) with sample quality checks and auto retry
- Affine/bilinear/quadratic robust regularized mapping selected by held-out error
- Three independent validation targets; rejection is not overwritten by manual success
- Face preview moved to avoid covering calibration targets; quality feedback during typing
- Local FastAPI service retains Dwell Eye endpoint and service identity

To run: npm install; launch run_backend.bat and run_frontend.bat. For reliable local MediaPipe loading on Windows, run prepare_mediapipe.bat once (requires an initial internet connection).

This is a prototype; validation error is not a claim of real-world accuracy. Test using a webcam before depending on gaze selection.
