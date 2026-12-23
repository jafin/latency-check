import { describe, expect, it } from 'vitest';
import { summarize } from './stats';

describe('summarize', () => {
  it('takes the middle sample as the median of an odd count', () => {
    expect(summarize([9, 1, 5]).median).toBe(5);
  });

  it('averages the two middle samples of an even count', () => {
    expect(summarize([10, 1, 4, 2]).median).toBe(3);
  });

  it('reports p95 by nearest rank', () => {
    expect(summarize(Array.from({ length: 20 }, (_, i) => 20 - i)).p95).toBe(19);
    expect(summarize(Array.from({ length: 100 }, (_, i) => i + 1)).p95).toBe(95);
    expect(summarize([7, 3]).p95).toBe(7);
  });

  it('measures jitter between consecutive successful samples', () => {
    expect(summarize([10, 14, null, 11]).jitter).toBe(3.5);
    expect(summarize([10, null]).jitter).toBeNull();
  });

  it('keeps lost pings out of the latency figures and counts them as loss', () => {
    expect(summarize([10, null, 20, null])).toMatchObject({ lossPct: 50, mean: 15, min: 10, max: 20, current: null });
  });

  it('has no latency figures when every ping is lost', () => {
    expect(summarize([null, null])).toEqual({
      sent: 2, current: null, median: null, mean: null, min: null, max: null, p95: null, jitter: null, lossPct: 100,
    });
  });

  it('has no figures at all without samples', () => {
    expect(summarize([])).toMatchObject({ sent: 0, median: null, p95: null, lossPct: null });
  });

  it('counts a 0 ms reply as a success', () => {
    expect(summarize([0, 0])).toMatchObject({ lossPct: 0, median: 0, min: 0, max: 0, current: 0, jitter: 0 });
  });
});
