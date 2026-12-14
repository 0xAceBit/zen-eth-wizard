import type { Handler } from '../http.js';
import { isMarketType, parseId, sendError, sendJson } from '../http.js';
import { getInsight } from '../insights.js';

/** Serves the stored AI note only. Public requests never trigger AI calls, which keeps costs predictable. */
export const insightHandler: Handler = async ({ res, params }) => {
  const id = parseId(params.id);
  if (!isMarketType(params.type) || id === null) return sendError(res, 400, 'Use /insight/{price|event}/{id}');
  const insight = await getInsight(params.type, id);
  if (!insight) return sendJson(res, 200, { status: 'pending', message: 'The AI note for this market is being prepared. It refreshes hourly.' }, 60);
  sendJson(res, 200, { status: 'ready', ...insight }, 120);
};
