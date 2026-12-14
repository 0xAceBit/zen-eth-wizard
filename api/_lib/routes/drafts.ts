import type { Handler } from '../http.js';
import { isMarketType, parseId, sendError, sendJson } from '../http.js';
import { getDraft } from '../agent.js';

/** Public, read-only: the agent's draft for a market and whether it was posted onchain. */
export const draftHandler: Handler = async ({ res, params }) => {
  const id = parseId(params.id);
  if (!isMarketType(params.type) || id === null) return sendError(res, 400, 'Use /drafts/{price|event}/{id}');
  const d = await getDraft(params.type, id);
  sendJson(res, 200, d ? { status: 'ready', ...d } : { status: 'none' }, 30);
};
