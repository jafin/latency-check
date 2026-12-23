/** Latency in ms, from the lower limit up to but not including the upper limit. */
export interface Range {
  from: number;
  to: number;
  label: string;
  color: string;
}

export const defaultRanges: readonly Range[] = [
  { from: 0, to: 70, label: 'Excellent', color: 'var(--excellent)' },
  { from: 70, to: 100, label: 'Good', color: 'var(--good)' },
  { from: 100, to: 150, label: 'Playable', color: 'var(--playable)' },
  { from: 150, to: 200, label: 'Rough', color: 'var(--rough)' },
  { from: 200, to: Infinity, label: 'Bad', color: 'var(--bad)' },
];

/** Ends the axis at the top of the range that holds the highest sample, so at least one range is in view. */
export function axisTop(highest: number, ranges = defaultRanges): number {
  const top = ranges.find((r) => highest < r.to)?.to ?? Infinity;
  return Number.isFinite(top) ? top : Math.ceil(highest * 1.1);
}

export const visibleRanges = (top: number, ranges = defaultRanges) => ranges.filter((r) => r.from < top);

/** Marks the range limits, unless only one range is in view or the top one is open-ended. The chart then picks its own ticks. */
export const axisTicks = (top: number, ranges = defaultRanges) =>
  ranges.slice(1).some((r) => r.to === top) ? [...visibleRanges(top, ranges).map((r) => r.from), top] : undefined;

export const rangeOf = (latency: number, ranges = defaultRanges) => ranges.find((r) => latency < r.to)!;

export const limitText = ({ from, to }: Range) =>
  from === 0 ? `<${to} ms` : Number.isFinite(to) ? `${from}–${to - 1} ms` : `${from}+ ms`;
