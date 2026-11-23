/** Robust per-target statistics; never manufacture missing gaze data. */
export type EyeFeature = [number, number];
export type SampleQuality = { ok: boolean; feature: EyeFeature; kept: number; jitter: number; reason: string };

const median = (xs: number[]) => {
  const values = [...xs].sort((a, b) => a - b);
  const middle = Math.floor(values.length / 2);
  return values.length % 2 ? values[middle] : (values[middle - 1] + values[middle]) / 2;
};

export function summarizeTarget(samples: EyeFeature[]): SampleQuality {
  const fallback: EyeFeature = [0, 0];
  if (samples.length < 10 || samples.some(p => p.length !== 2 || !p.every(Number.isFinite)))
    return {ok: false, feature: fallback, kept: 0, jitter: Infinity, reason: 'Not enough valid eye samples. Hold your gaze on the dot.'};
  const center: EyeFeature = [median(samples.map(p => p[0])), median(samples.map(p => p[1]))];
  const mad: EyeFeature = [0, 1].map(col => median(samples.map(p => Math.abs(p[col] - center[col])))) as EyeFeature;
  const cutoffs = mad.map(value => Math.max(0.014, 3.5 * 1.4826 * value));
  const retained = samples.filter(p => p.every((value, col) => Math.abs(value - center[col]) <= cutoffs[col]));
  if (retained.length < Math.ceil(samples.length * .7))
    return {ok: false, feature: center, kept: retained.length, jitter: Infinity, reason: 'Eye landmarks were unstable. Keep your head still and avoid blinking while the dot fills.'};
  const estimate: EyeFeature = [median(retained.map(p => p[0])), median(retained.map(p => p[1]))];
  const jitter = Math.sqrt(retained.reduce((sum, p) => sum + (p[0] - estimate[0])**2 + (p[1] - estimate[1])**2, 0) / retained.length);
  const ok = jitter <= 0.043;
  return {ok, feature: estimate, kept: retained.length, jitter,
    reason: ok ? '' : 'Gaze moved during collection. Follow the highlighted point and hold still.'};
}
