import type { Handler } from '../http.js';
import { sendJson } from '../http.js';
import { cached, getJson } from '../cache.js';
import { listAllMarkets, type MarketView } from '../chain.js';
import type { Snapshot } from '../scoring.js';
import { snapKey } from './cron.js';

const slim = (m: MarketView) => ({
  type: m.type, id: m.id, title: m.title, category: m.category, totalPool: m.totalPool, labels: m.labels,
  impliedProbabilities: m.impliedProbabilities, closesAt: m.closesAt, status: m.status, url: m.url,
});

/** Cross-market analytics over Novyn's own markets. */
export const analyticsHandler: Handler = async ({ res }) => {
  const body = await cached('api:analytics', 90, async () => {
    const all = await listAllMarkets(100);
    const open = all.filter((m) => m.status === 'open');
    const staked = open.filter((m) => m.totalPool >= 0.05 && m.labels.length > 1);

    const byCategory: Record<string, { markets: number; totalPool: number }> = {};
    for (const m of all) {
      const c = (byCategory[m.category] ??= { markets: 0, totalPool: 0 });
      c.markets += 1;
      c.totalPool += m.totalPool;
    }

    // Biggest 24h moves in the leading option's implied chance, from stored hourly snapshots.
    const movers: { market: ReturnType<typeof slim>; option: string; from: number; to: number; delta: number }[] = [];
    for (const m of staked.slice(0, 40)) {
      const snaps = (await getJson<Snapshot[]>(snapKey(m.type, m.id))) ?? [];
      const recent = snaps.filter((s) => Date.now() - s.t <= 26 * 3600 * 1000 && s.probs.length === m.labels.length);
      if (recent.length < 2) continue;
      const first = recent[0], last = recent[recent.length - 1];
      let best = 0, bi = 0;
      first.probs.forEach((p, i) => { const d = last.probs[i] - p; if (Math.abs(d) > Math.abs(best)) { best = d; bi = i; } });
      if (Math.abs(best) >= 0.01) movers.push({ market: slim(m), option: m.labels[bi], from: first.probs[bi], to: last.probs[bi], delta: best });
    }
    movers.sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta));

    return {
      totals: { markets: all.length, open: open.length, totalStaked: all.reduce((s, m) => s + m.totalPool, 0) },
      trending: [...open].sort((a, b) => b.totalPool - a.totalPool).slice(0, 5).map(slim),
      mostContested: [...staked].sort((a, b) => Math.max(...a.impliedProbabilities) - Math.max(...b.impliedProbabilities)).slice(0, 5).map(slim),
      closingSoon: [...open].sort((a, b) => a.closesAt.localeCompare(b.closesAt)).slice(0, 5).map(slim),
      movers: movers.slice(0, 5),
      byCategory,
      updatedAt: new Date().toISOString(),
    };
  });
  sendJson(res, 200, body, 90);
};
