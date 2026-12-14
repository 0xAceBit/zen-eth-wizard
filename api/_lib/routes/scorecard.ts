import type { Handler } from '../http.js';
import { sendJson } from '../http.js';
import { cached, getJson } from '../cache.js';
import { aggregate, type ScoreRecord } from '../scoring.js';
import { SCORE_INDEX, scoreKey } from './cron.js';

/** Public scorecard: how the crowd, the Sentiment Index and the AI notes did against settled outcomes. */
export const scorecardHandler: Handler = async ({ res }) => {
  const body = await cached('api:scorecard', 120, async () => {
    const index = (await getJson<string[]>(SCORE_INDEX)) ?? [];
    const records = (await Promise.all(
      index.map((k) => { const [type, id] = k.split(':'); return getJson<ScoreRecord>(scoreKey(type, Number(id))); }),
    )).filter((r): r is ScoreRecord => r !== null);
    return {
      ...aggregate(records),
      recent: records.slice(-10).reverse().map((r) => ({ type: r.type, id: r.id, category: r.category, crowdHit: r.crowd.hit, topProb: r.crowd.topProb, aiHit: r.ai?.hit ?? null })),
      note: 'Forecasts are hourly snapshots taken while a market was open. Testnet sample sizes are small, so treat early numbers with care.',
      updatedAt: new Date().toISOString(),
    };
  });
  sendJson(res, 200, body, 120);
};
