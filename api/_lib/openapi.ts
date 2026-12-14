const marketSchema = {
  type: 'object',
  properties: {
    type: { type: 'string', enum: ['price', 'event'] },
    id: { type: 'integer' },
    title: { type: 'string' },
    category: { type: 'string' },
    asset: { type: 'string', nullable: true },
    strikeUsd: { type: 'number', nullable: true },
    labels: { type: 'array', items: { type: 'string' } },
    pools: { type: 'array', items: { type: 'number' }, description: 'zkLTC staked per option' },
    totalPool: { type: 'number' },
    impliedProbabilities: { type: 'array', items: { type: 'number' } },
    closesAt: { type: 'string', format: 'date-time' },
    status: { type: 'string', enum: ['open', 'locked', 'closed', 'settled', 'void'] },
    winningOption: { type: 'integer', nullable: true, description: '1-based index of the winning option' },
    creator: { type: 'string' },
    resolver: { type: 'string' },
    proposedOption: { type: 'integer', nullable: true },
    rules: { type: 'string', nullable: true },
    url: { type: 'string' },
  },
} as const;

const typeParam = { name: 'type', in: 'path', required: true, schema: { type: 'string', enum: ['price', 'event'] } };
const idParam = { name: 'id', in: 'path', required: true, schema: { type: 'integer', minimum: 1 } };

/** OpenAPI description of the public, read-only Novyn API. Extended as endpoints are added. */
export function openApiDocument(baseUrl: string) {
  return {
    openapi: '3.0.3',
    info: {
      title: 'Novyn Market Intelligence API',
      version: '1.0.0',
      description:
        'Read-only data about prediction markets on LitVM LiteForge Testnet. Responses are cached for 30 to 120 seconds and rate limited per IP (120 requests per minute). Data is informational and not financial advice.',
    },
    servers: [{ url: baseUrl || '/' }],
    paths: {
      '/api/v1/markets': {
        get: {
          summary: 'List markets',
          parameters: [
            { name: 'type', in: 'query', schema: { type: 'string', enum: ['price', 'event'] } },
            { name: 'status', in: 'query', schema: { type: 'string', enum: ['open', 'locked', 'closed', 'settled', 'void'] } },
            { name: 'category', in: 'query', schema: { type: 'string' } },
            { name: 'limit', in: 'query', schema: { type: 'integer', minimum: 1, maximum: 100, default: 30 } },
          ],
          responses: { '200': { description: 'Markets, largest pool first', content: { 'application/json': { schema: { type: 'object', properties: { count: { type: 'integer' }, markets: { type: 'array', items: marketSchema } } } } } } },
        },
      },
      '/api/v1/markets/{type}/{id}': {
        get: {
          summary: 'Get one market',
          parameters: [typeParam, idParam],
          responses: { '200': { description: 'Market', content: { 'application/json': { schema: marketSchema } } }, '404': { description: 'Not found' } },
        },
      },
      '/api/v1/history/{type}/{id}': {
        get: {
          summary: 'Pool history for a market',
          description: 'Cumulative pools and implied probabilities over time, rebuilt from onchain Staked events. Timestamps are approximate (derived from block numbers). The coverage field says how much history was scanned.',
          parameters: [typeParam, idParam],
          responses: { '200': { description: 'History' }, '404': { description: 'Not found' } },
        },
      },
      '/api/v1/sentiment/{type}/{id}': {
        get: {
          summary: 'Sentiment Index',
          description: 'A 0 to 100 score with every component, its weight and detail. Price markets get a directional score; events get a consensus score.',
          parameters: [typeParam, idParam],
          responses: { '200': { description: 'Sentiment' }, '404': { description: 'Not found' } },
        },
      },
      '/api/v1/sentiment/mood': { get: { summary: 'Crypto market mood', responses: { '200': { description: 'Fear and Greed plus 24h moves' } } } },
      '/api/v1/insight/{type}/{id}': {
        get: {
          summary: 'Stored AI market note',
          description: 'Returns the note prepared by the hourly job, or status "pending". Public requests never trigger AI calls.',
          parameters: [typeParam, idParam],
          responses: { '200': { description: 'Insight or pending' } },
        },
      },
      '/api/v1/drafts/{type}/{id}': {
        get: { summary: 'Agent outcome draft', parameters: [typeParam, idParam], responses: { '200': { description: 'Draft or status "none"' } } },
      },
      '/api/v1/scorecard': { get: { summary: 'Accuracy scorecard', responses: { '200': { description: 'Hit rates, Brier scores and calibration' } } } },
      '/api/v1/analytics': { get: { summary: 'Cross-market analytics', responses: { '200': { description: 'Trending, contested, closing soon, movers, categories' } } } },
    },
  };
}
