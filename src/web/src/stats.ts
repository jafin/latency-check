/** One ping result in ms; null is a lost ping. */
export type Sample = number | null;

export interface Stats {
  sent: number;
  current: Sample;
  median: number | null;
  mean: number | null;
  min: number | null;
  max: number | null;
  p95: number | null;
  jitter: number | null;
  spikesPerMin: number | null;
  lossPct: number | null;
}

/** A spike is more than 10 ms and more than 50% above the median. Consecutive high samples are one spike. */
function countSpikes(ok: readonly number[], median: number) {
  const limit = median + Math.max(10, median / 2);
  return ok.filter((s, i) => s > limit && !(i > 0 && ok[i - 1]! > limit)).length;
}

export function summarize(samples: readonly Sample[]): Stats {
  const ok = samples.filter((s) => s !== null);
  const sorted = ok.toSorted((a, b) => a - b);
  const n = sorted.length;
  const at = (i: number) => sorted[i] ?? null;
  const sum = (values: number[]) => values.reduce((a, b) => a + b, 0);
  const middle = Math.floor(n / 2);
  const median = n === 0 ? null : n % 2 ? sorted[middle]! : (sorted[middle - 1]! + sorted[middle]!) / 2;
  return {
    sent: samples.length,
    current: samples.at(-1) ?? null,
    median,
    mean: n === 0 ? null : sum(ok) / n,
    min: at(0),
    max: at(n - 1),
    // Nearest rank: the smallest sample that is at or above 95% of the samples.
    p95: at(Math.ceil((n * 95) / 100) - 1),
    jitter: n < 2 ? null : sum(ok.slice(1).map((s, i) => Math.abs(s - ok[i]!))) / (n - 1),
    // One sample is one second. A run under a minute counts as a full minute, so an early spike is not multiplied.
    spikesPerMin: median === null ? null : countSpikes(ok, median) / Math.max(1, samples.length / 60),
    lossPct: samples.length === 0 ? null : ((samples.length - n) / samples.length) * 100,
  };
}
