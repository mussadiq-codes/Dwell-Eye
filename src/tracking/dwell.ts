/**
 * Gaze and mouse-hover simulation share this one-shot dwell engine.
 * A target fires only once per uninterrupted focus. To type the same key again,
 * the pointer/gaze must leave its logical target for at least REARM_MS.
 *
 * Important: the Dwell Eye keyboard redraws DOM elements when a key is clicked.
 * Locking by HTMLButtonElement identity would accidentally re-arm an identical
 * replacement button. We therefore lock a stable semantic key instead.
 */
const TARGETS = [
  '#groups button', '#letters button', '#phrases button', '#undo', '#space',
  '#backspace', '#enter', '#copy', '#clear', '#speak', '#back', '#caps', '#extras',
  '#next', '#minus', '#plus', 'button[data-language]',
].join(',');
const REARM_MS = 250;

function identity(button: HTMLButtonElement): string {
  if (button.dataset.dwellKey) return button.dataset.dwellKey;
  if (button.dataset.language) return 'language:' + button.dataset.language;
  if (button.id) return 'action:' + button.id;
  // Explicitly allow stable fallback for additional controls with a role.
  return 'label:' + button.textContent?.trim();
}

export class DwellEngine {
  private target: HTMLButtonElement | null = null;
  private targetKey: string | null = null;
  private enterAt = 0;
  private lockedKey: string | null = null;
  private leftAt = 0;
  private activatedTimer: number | null = null;

  cancel() {
    this.target?.classList.remove('gaze-focused');
    this.target?.style.removeProperty('--gaze-progress');
    this.target = null;
    this.targetKey = null;
    this.enterAt = 0;
  }
  reset() {
    this.cancel();
    this.lockedKey = null;
    this.leftAt = 0;
    if (this.activatedTimer !== null) {
      clearTimeout(this.activatedTimer);
      this.activatedTimer = null;
    }
  }

  focus(x: number, y: number, now: number) {
    const el = document.elementFromPoint(x, y)?.closest<HTMLButtonElement>(TARGETS);
    const next = el && !el.disabled && el.getClientRects().length ? el : null;
    const key = next ? identity(next) : null;

    if (this.lockedKey !== null) {
      if (key === this.lockedKey) {
        this.leftAt = 0;
        this.cancel();
        return;
      }
      if (!this.leftAt) this.leftAt = now;
      if (now - this.leftAt < REARM_MS) {
        this.cancel();
        return;
      }
      this.lockedKey = null;
      this.leftAt = 0;
    }

    // A re-render can replace the DOM node while preserving a logical key.
    // Keep dwell timing for that key unless the pointer actually leaves it.
    if (key !== this.targetKey) {
      this.cancel();
      this.target = next;
      this.targetKey = key;
      this.enterAt = now;
    } else if (next !== this.target) {
      this.target?.classList.remove('gaze-focused');
      this.target = next;
    }

    if (!next) return;
    next.classList.add('gaze-focused');
    const dwellSlider = document.querySelector<HTMLInputElement>('#dwell');
    const seconds = Number(dwellSlider?.value ?? 1);
    const milliseconds = Math.max(500, Math.min(3000, (Number.isFinite(seconds) ? seconds : 1) * 1000));
    const progress = Math.max(0, Math.min(1, (now - this.enterAt) / milliseconds));
    next.style.setProperty('--gaze-progress', `${Math.round(progress * 100)}%`);

    if (progress >= 1) {
      this.lockedKey = key;
      this.leftAt = 0;
      this.cancel();
      next.classList.add('gaze-confirmed');
      if (this.activatedTimer !== null) window.clearTimeout(this.activatedTimer);
      this.activatedTimer = window.setTimeout(() => next.classList.remove('gaze-confirmed'), 480);
      next.click(); // Calls the existing Dwell Eye keyboard button handler exactly once.
    }
  }
}
