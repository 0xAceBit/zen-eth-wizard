// Run with: bun test
import { describe, expect, test } from 'bun:test';
import { buildHistory, type StakeRow } from '../api/_lib/indexer';

const head = { number: 1_000_000, timestamp: 1_800_000_000 };
const cov = { fromBlock: 0, toBlock: 1_000_000, complete: true, source: 'index' as const };
const wei = (n: number) => (BigInt(Math.round(n * 1e6)) * 10n ** 12n).toString();
const row = (b: number, o: number, amount: number, u = '0xa'): StakeRow => ({ b, l: 0, u, o, a: wei(amount) });

describe('buildHistory', () => {
  test('ends exactly at the current pools', () => {
    const h = buildHistory([row(999_000, 0, 1), row(999_500, 1, 2)], [1, 2], head, cov);
    expect(h.points[h.points.length - 1].pools).toEqual([1, 2]);
    expect(h.stakeCount).toBe(2);
  });
  test('accumulates stakes in block order', () => {
    const h = buildHistory([row(999_500, 1, 2), row(999_000, 0, 1)], [1, 2], head, cov);
    const mid = h.points[h.points.length - 2].pools;
    expect(mid).toEqual([1, 2]);
    expect(h.points[1].pools).toEqual([1, 0]);
  });
  test('folds stakes older than the scan window into an opening balance', () => {
    const h = buildHistory([row(999_900, 0, 1)], [11, 5], head, { ...cov, complete: false });
    expect(h.points[0].pools).toEqual([10, 5]);
  });
  test('counts unique stakers and recent activity', () => {
    const h = buildHistory([row(999_990, 0, 1, '0xa'), row(999_995, 0, 1, '0xa'), row(999_999, 1, 1, '0xb')], [2, 1], head, cov);
    expect(h.uniqueStakers).toBe(2);
    expect(h.lastHour[0]).toBeCloseTo(2);
  });
  test('returns a single point when nothing was staked', () => {
    const h = buildHistory([], [0, 0], head, cov);
    expect(h.points.length).toBe(1);
    expect(h.points[0].probabilities).toEqual([0.5, 0.5]);
  });
});
