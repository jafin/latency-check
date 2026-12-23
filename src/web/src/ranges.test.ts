import { describe, expect, it } from 'vitest';
import { axisTicks, axisTop, defaultRanges, limitText, rangeOf, visibleRanges } from './ranges';

const inView = (highest: number) => visibleRanges(axisTop(highest)).map((r) => r.from);

describe('performance ranges', () => {
  it('cover every latency without gaps', () => {
    expect(defaultRanges.map((r) => [r.from, r.to])).toEqual([[0, 70], [70, 100], [100, 150], [150, 200], [200, Infinity]]);
  });

  it('always show the range that holds the highest sample', () => {
    expect(inView(0)).toEqual([0]);
    expect(inView(69)).toEqual([0]);
    expect(inView(70)).toEqual([0, 70]);
    expect(inView(149)).toEqual([0, 70, 100]);
    expect(inView(199)).toEqual([0, 70, 100, 150]);
    expect(inView(200)).toEqual([0, 70, 100, 150, 200]);
  });

  it('rate a latency, with each lower limit in the slower range', () => {
    const rate = (ms: number) => rangeOf(ms).label;
    expect([0, 69.5, 70, 99.5, 100, 150, 200, 5000].map(rate)).toEqual([
      'Excellent', 'Excellent', 'Good', 'Good', 'Playable', 'Rough', 'Bad', 'Bad',
    ]);
  });

  it('describe their limits', () => {
    expect(defaultRanges.map(limitText)).toEqual(['<70 ms', '70–99 ms', '100–149 ms', '150–199 ms', '200+ ms']);
  });

  it('leave room above a sample in the open-ended range', () => {
    expect(axisTop(300)).toBeGreaterThan(300);
  });

  it('leave the ticks to the chart when only one range is in view', () => {
    expect(axisTicks(axisTop(5))).toBeUndefined();
  });

  it('put axis ticks on their limits', () => {
    expect(axisTicks(axisTop(80))).toEqual([0, 70, 100]);
    expect(axisTicks(axisTop(120))).toEqual([0, 70, 100, 150]);
    expect(axisTicks(axisTop(300))).toBeUndefined();
  });
});
