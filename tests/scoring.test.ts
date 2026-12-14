// Run with: bun test
import { describe, expect, test } from 'bun:test';
import { aggregate, scoreMarket, type Snapshot } from '../api/_lib/scoring';

const snap = (probs: number[], sentiment: number | null = null, lean: Snapshot['lean'] = null): Snapshot => ({ t: 1, probs, sentiment, lean });
const mk = (winner: number, s: Snapshot, type: 'price' | 'event' = 'price') =>
  scoreMarket({ type, id: 1, category: 'Crypto', options: s.probs.length, winner, snapshot: s });

describe('scoreMarket', () => {
  test('crowd hit and Brier for a confident correct call', () => {
    const r = mk(1, snap([0.8, 0.2]));
    expect(r.crowd.hit).toBe(true);
    expect(r.crowd.brier).toBeCloseTo(0.08);
  });
  test('crowd miss', () => {
    const r = mk(2, snap([0.8, 0.2]));
    expect(r.crowd.hit).toBe(false);
    expect(r.crowd.brier).toBeCloseTo(1.28);
  });
  test('sentiment abstains in the neutral band and calls up or down outside it', () => {
    expect(mk(1, snap([0.5, 0.5], 50)).sentiment!.call).toBe(0);
    expect(mk(1, snap([0.5, 0.5], 70)).sentiment).toMatchObject({ call: 1, hit: true });
    expect(mk(1, snap([0.5, 0.5], 30)).sentiment).toMatchObject({ call: 2, hit: false });
  });
  test('AI lean scoring', () => {
    const r = mk(2, snap([0.5, 0.5], null, { option: 2, probability: 0.7 }));
    expect(r.ai).toMatchObject({ hit: true });
    expect(r.ai!.brier).toBeCloseTo(0.09);
  });
  test('events get no directional sentiment call', () => {
    expect(mk(1, snap([0.6, 0.4], 80), 'event').sentiment).toBeNull();
  });
});

describe('aggregate', () => {
  test('is not ready below the minimum sample', () => {
    const a = aggregate([mk(1, snap([0.7, 0.3]))]);
    expect(a.ready).toBe(false);
    expect(a.settledMarkets).toBe(1);
  });
  test('becomes ready with enough markets and computes rates', () => {
    const rs = Array.from({ length: 10 }, (_, i) => mk(i < 7 ? 1 : 2, snap([0.7, 0.3])));
    const a = aggregate(rs);
    expect(a.ready).toBe(true);
    expect(a.crowd.hitRate).toBeCloseTo(0.7);
    const bin = a.calibration.find((b) => b.count > 0)!;
    expect(bin.predicted).toBeCloseTo(0.7);
    expect(bin.actual).toBeCloseTo(0.7);
  });
  test('handles empty input', () => {
    const a = aggregate([]);
    expect(a.crowd.hitRate).toBeNull();
    expect(a.ready).toBe(false);
  });
});
