import type { Handler } from '../http.js';
import { isMarketType, parseId, sendError, sendJson } from '../http.js';
import { cached } from '../cache.js';
import { getMarket, listAllMarkets, listMarkets, type MarketType, type MarketView } from '../chain.js';

const STATUSES = new Set(['open', 'locked', 'closed', 'settled', 'void']);

export const listHandler: Handler = async ({ res, url }) => {
  const type = url.searchParams.get('type');
  const status = url.searchParams.get('status');
  const category = url.searchParams.get('category');
  const limit = Math.min(Math.max(parseInt(url.searchParams.get('limit') ?? '30', 10) || 30, 1), 100);
  if (type && !isMarketType(type)) return sendError(res, 400, 'type must be "price" or "event"');
  const kind = type as MarketType | null;
  if (status && !STATUSES.has(status)) return sendError(res, 400, 'status must be open, locked, closed, settled or void');

  const all = await cached<MarketView[]>(`api:markets:${kind ?? 'all'}`, 60, () =>
    kind ? listMarkets(kind, 100) : listAllMarkets(100),
  );
  let rows = all;
  if (status) rows = rows.filter((m) => m.status === status);
  if (category) rows = rows.filter((m) => m.category.toLowerCase() === category.toLowerCase());
  rows = [...rows].sort((a, b) => b.totalPool - a.totalPool || b.id - a.id).slice(0, limit);
  sendJson(res, 200, { count: rows.length, markets: rows }, 60);
};

export const detailHandler: Handler = async ({ res, params }) => {
  const id = parseId(params.id);
  if (!isMarketType(params.type) || id === null) return sendError(res, 400, 'Use /markets/{price|event}/{id}');
  const m = await cached<MarketView | null>(`api:market:${params.type}:${id}`, 30, () => getMarket(params.type as 'price' | 'event', id));
  if (!m) return sendError(res, 404, 'Market not found');
  sendJson(res, 200, m, 30);
};
