import type { Handler } from '../http.js';
import { isMarketType, parseId, sendError, sendJson } from '../http.js';
import { getMarket } from '../chain.js';
import { buildHistory, getStakeRows, type History } from '../indexer.js';
import { cached } from '../cache.js';

/** Shared by the history route and the sentiment route so both reuse the same cached scan. */
export async function loadHistory(type: 'price' | 'event', id: number, pools: number[], totalPool: number): Promise<History> {
  return cached<History>(`api:history:${type}:${id}:${totalPool.toFixed(6)}`, 120, async () => {
    const { rows, head, coverage } = await getStakeRows(type, id);
    return buildHistory(rows, pools, head, coverage);
  });
}

export const historyHandler: Handler = async ({ res, params }) => {
  const id = parseId(params.id);
  if (!isMarketType(params.type) || id === null) return sendError(res, 400, 'Use /history/{price|event}/{id}');
  const type = params.type;
  const market = await getMarket(type, id);
  if (!market) return sendError(res, 404, 'Market not found');

  const history = await loadHistory(type, id, market.pools, market.totalPool);
  sendJson(res, 200, { type, id, labels: market.labels, ...history }, 120);
};
