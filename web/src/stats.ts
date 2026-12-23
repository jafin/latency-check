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
  lossPct: number | null;
}

export function summarize(samples: readonly Sample[]): Stats {
  const ok = samples.filter((s) => s !== null);
  const sorted = ok.toSorted((a, b) => a - b);
  const n = sorted.length;
  const at = (i: number) => sorted[i] ?? null;
  const sum = (values: number[]) => values.reduce((a, b) => a + b, 0);
  const middle = Math.floor(n / 2);
  return {
    sent: samples.length,
    current: samples.at(-1) ?? null,
    median: n === 0 ? null : n % 2 ? sorted[middle]! : (sorted[middle - 1]! + sorted[middle]!) / 2,
    mean: n === 0 ? null : sum(ok) / n,
    min: at(0),
    max: at(n - 1),
    // Nearest rank: the smallest sample that is at or above 95% of the samples.
    p95: at(Math.ceil((n * 95) / 100) - 1),
    jitter: n < 2 ? null : sum(ok.slice(1).map((s, i) => Math.abs(s - ok[i]!))) / (n - 1),
    lossPct: samples.length === 0 ? null : ((samples.length - n) / samples.length) * 100,
  };
}
