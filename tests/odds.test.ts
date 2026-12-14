// Run with: bun test
import { describe, expect, test } from 'bun:test';
import { concentration, impliedProbabilities, oddsTable, payoutIfWins, probabilitiesAfterStake, scenarios } from '../src/lib/odds';

describe('impliedProbabilities', () => {
  test('splits an empty pool evenly', () => {
    expect(impliedProbabilities([0, 0])).toEqual([0.5, 0.5]);
    expect(impliedProbabilities([0, 0, 0, 0])).toEqual([0.25, 0.25, 0.25, 0.25]);
  });
  test('uses pool share', () => {
    const p = impliedProbabilities([30, 10]);
    expect(p[0]).toBeCloseTo(0.75);
    expect(p[1]).toBeCloseTo(0.25);
  });
  test('handles no options', () => {
    expect(impliedProbabilities([])).toEqual([]);
  });
});

describe('payoutIfWins', () => {
  test('first staker on an empty market gets the whole pool back', () => {
    expect(payoutIfWins([0, 0], 0, 5)).toBeCloseTo(5);
  });
  test('sole winner on a side takes the whole pool', () => {
    // pools 0 / 10, I stake 5 on side 0 -> I hold all of side 0, total 15
    expect(payoutIfWins([0, 10], 0, 5)).toBeCloseTo(15);
  });
  test('shares the pool pro-rata with existing stakers', () => {
    // side 0 has 10, I add 10 -> I own half of 20; total 30 -> payout 15
    expect(payoutIfWins([10, 10], 0, 10)).toBeCloseTo(15);
  });
  test('zero or negative stake pays nothing', () => {
    expect(payoutIfWins([10, 10], 0, 0)).toBe(0);
    expect(payoutIfWins([10, 10], 0, -1)).toBe(0);
  });
  test('invalid option pays nothing', () => {
    expect(payoutIfWins([10, 10], 5, 1)).toBe(0);
  });
});

describe('oddsTable and scenarios', () => {
  test('multiples are above 1 when the other side has stake', () => {
    const rows = oddsTable([10, 30]);
    expect(rows[0].multiple).toBeGreaterThan(rows[1].multiple);
    expect(rows[1].multiple).toBeGreaterThan(1);
  });
  test('scenarios cover win, lose and void', () => {
    const s = scenarios(['UP', 'DOWN'], [10, 10], 0, 10);
    expect(s.map((x) => x.kind)).toEqual(['win', 'lose', 'void']);
    expect(s[0].payout).toBeCloseTo(15);
    expect(s[1].profit).toBe(-10);
    expect(s[2].payout).toBe(10);
  });
  test('no scenarios without a stake', () => {
    expect(scenarios(['A', 'B'], [1, 1], 0, 0)).toEqual([]);
  });
});

describe('probabilitiesAfterStake and concentration', () => {
  test('a stake moves the odds toward its option', () => {
    const before = impliedProbabilities([10, 10]);
    const after = probabilitiesAfterStake([10, 10], 0, 10);
    expect(after[0]).toBeGreaterThan(before[0]);
    expect(after[0] + after[1]).toBeCloseTo(1);
  });
  test('concentration is 1/n when balanced and 1 when one-sided', () => {
    expect(concentration([5, 5])).toBeCloseTo(0.5);
    expect(concentration([10, 0])).toBe(1);
  });
});
