export interface Range {
  from: number;
  to: number;
  label: string;
  color: string;
}

export const defaultRanges: readonly Range[] = [
  { from: 20, to: 50, label: 'Solid gameplay', color: 'var(--good)' },
  { from: 50, to: 100, label: 'Playable but not rough', color: 'var(--warning)' },
  { from: 100, to: 150, label: 'Noticeable delay and rubberbanding', color: 'var(--serious)' },
  { from: 150, to: Infinity, label: 'Give up, boomer', color: 'var(--critical)' },
];

/** Ends the axis at the top of the range that holds the highest sample, so at least one range is in view. */
export function axisTop(highest: number, ranges = defaultRanges): number {
  const top = ranges.find((r) => highest <= r.to)?.to ?? Infinity;
  return Number.isFinite(top) ? top : Math.ceil(highest * 1.1);
}

export const visibleRanges = (top: number, ranges = defaultRanges) => ranges.filter((r) => r.from < top);

/** Marks the range limits. The open-ended range has no upper limit, so it keeps the chart's own ticks. */
export const axisTicks = (top: number, ranges = defaultRanges) =>
  ranges.some((r) => r.to === top) ? [0, ...visibleRanges(top, ranges).map((r) => r.from), top] : undefined;

const storageKey = 'latency.showRanges';
export const loadShowRanges = () => localStorage.getItem(storageKey) !== 'false';
export const saveShowRanges = (show: boolean) => localStorage.setItem(storageKey, String(show));
