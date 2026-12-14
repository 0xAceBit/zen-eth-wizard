import type { Handler } from '../http.js';
import { isMarketType, parseId, sendError, sendJson } from '../http.js';
import { cached } from '../cache.js';
import { getMarket, type MarketView } from '../chain.js';
import { ASSETS, assetStats, fearAndGreed, isAsset } from '../data.js';
import { eventSentiment, priceSentiment } from '../sentimentScore.js';
import { getInsight } from '../insights.js';
import { loadHistory } from './history.js';

export async function sentimentFor(m: MarketView) {
  const [history, insight] = await Promise.all([loadHistory(m.type, m.id, m.pools, m.totalPool), getInsight(m.type, m.id)]);

  if (m.type === 'price') {
    const [fng, stats] = await Promise.all([
      cached('api:fng', 600, fearAndGreed),
      m.asset && isAsset(m.asset) ? cached(`api:stats:${m.asset}`, 300, () => assetStats(m.asset as 'BTC')) : Promise.resolve(null),
    ]);
    const total = m.totalPool;
    const s = priceSentiment({
      upShare: total > 0 ? m.pools[0] / total : 0.5,
      totalPool: total,
      up24h: history.last24h[0] ?? 0,
      down24h: history.last24h[1] ?? 0,
      fearGreed: fng?.value ?? null,
      change24hPct: stats?.change24hPct ?? null,
      news: insight ? insight.newsScore : null,
    });
    return { type: m.type, id: m.id, kind: 'directional' as const, ...s, leader: null, updatedAt: new Date().toISOString() };
  }

  const s = eventSentiment({
    labels: m.labels,
    shares: m.impliedProbabilities,
    totalPool: m.totalPool,
    flow24h: history.last24h,
    news: insight?.lean ? insight.lean.probability : null,
  });
  return { type: m.type, id: m.id, kind: 'consensus' as const, ...s, updatedAt: new Date().toISOString() };
}

export const sentimentHandler: Handler = async ({ res, params }) => {
  const id = parseId(params.id);
  if (!isMarketType(params.type) || id === null) return sendError(res, 400, 'Use /sentiment/{price|event}/{id}');
  const m = await getMarket(params.type, id);
  if (!m) return sendError(res, 404, 'Market not found');
  sendJson(res, 200, await cached(`api:sentiment:${m.type}:${m.id}:${m.totalPool.toFixed(6)}`, 120, () => sentimentFor(m)), 120);
};

export const moodHandler: Handler = async ({ res }) => {
  const mood = await cached('api:mood', 300, async () => {
    const [fng, ...stats] = await Promise.all([fearAndGreed(), ...ASSETS.map((a) => assetStats(a))]);
    return { fearAndGreed: fng, assets: stats.filter((s) => s !== null), updatedAt: new Date().toISOString() };
  });
  sendJson(res, 200, mood, 300);
};
