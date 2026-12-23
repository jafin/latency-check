import { describe, expect, it } from 'vitest';
import { axisTicks, axisTop, defaultRanges, visibleRanges } from './ranges';

const inView = (highest: number) => visibleRanges(axisTop(highest)).map((r) => r.from);

describe('performance ranges', () => {
  it('cover everything above 10 ms without gaps', () => {
    expect(defaultRanges.map((r) => [r.from, r.to])).toEqual([[10, 50], [50, 100], [100, 150], [150, Infinity]]);
  });

  it('always show the range that holds the highest sample', () => {
    expect(inView(0)).toEqual([10]);
    expect(inView(50)).toEqual([10]);
    expect(inView(51)).toEqual([10, 50]);
    expect(inView(150)).toEqual([10, 50, 100]);
    expect(inView(151)).toEqual([10, 50, 100, 150]);
  });

  it('leave room above a sample in the open-ended range', () => {
    expect(axisTop(300)).toBeGreaterThan(300);
  });

  it('put axis ticks on their limits', () => {
    expect(axisTicks(axisTop(5))).toEqual([0, 10, 50]);
    expect(axisTicks(axisTop(120))).toEqual([0, 10, 50, 100, 150]);
    expect(axisTicks(axisTop(300))).toBeUndefined();
  });
});
