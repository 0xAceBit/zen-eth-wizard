// Run with: bun test
import { describe, expect, test } from 'bun:test';
import { eventSentiment, priceSentiment } from '../api/_lib/sentimentScore';

const base = { upShare: 0.5, totalPool: 2, up24h: 0, down24h: 0, fearGreed: 50, change24hPct: 0, news: 0 };

describe('priceSentiment', () => {
  test('is neutral for a balanced market with neutral data', () => {
    const s = priceSentiment(base);
    expect(s.score).toBe(50);
    expect(s.label).toBe('Neutral');
  });
  test('turns bullish when the crowd, momentum, mood and news all lean up', () => {
    const s = priceSentiment({ upShare: 0.9, totalPool: 5, up24h: 2, down24h: 0, fearGreed: 80, change24hPct: 5, news: 0.8 });
    expect(s.score).toBeGreaterThan(75);
    expect(s.label).toBe('Bullish');
  });
  test('turns bearish when everything leans down', () => {
    const s = priceSentiment({ upShare: 0.1, totalPool: 5, up24h: 0, down24h: 2, fearGreed: 10, change24hPct: -6, news: -0.8 });
    expect(s.score).toBeLessThan(25);
  });
  test('drops missing components and rescales the rest', () => {
    const s = priceSentiment({ ...base, totalPool: 0, fearGreed: null, change24hPct: null, news: null });
    expect(s.components.filter((c) => c.score !== null).length).toBe(0);
    expect(s.score).toBe(50);
  });
  test('a tiny pool carries little weight', () => {
    const tiny = priceSentiment({ ...base, upShare: 1, totalPool: 0.01 });
    const big = priceSentiment({ ...base, upShare: 1, totalPool: 5 });
    expect(big.score).toBeGreaterThan(tiny.score);
  });
});

describe('eventSentiment', () => {
  test('is contested when options are evenly split', () => {
    const s = eventSentiment({ labels: ['A', 'B', 'C'], shares: [1 / 3, 1 / 3, 1 / 3], totalPool: 3, flow24h: [1, 1, 1], news: null });
    expect(s.label).toBe('Contested');
  });
  test('shows strong consensus and names the leader', () => {
    const s = eventSentiment({ labels: ['Yes', 'No'], shares: [0.95, 0.05], totalPool: 4, flow24h: [1, 0], news: 0.9 });
    expect(s.label).toBe('Strong consensus');
    expect(s.leader).toBe('Yes');
  });
  test('handles no stakes', () => {
    const s = eventSentiment({ labels: ['Yes', 'No'], shares: [0.5, 0.5], totalPool: 0, flow24h: [0, 0], news: null });
    expect(s.leader).toBeNull();
    expect(s.score).toBe(50);
  });
});
