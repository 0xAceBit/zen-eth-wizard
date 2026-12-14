import type { IncomingMessage, ServerResponse } from 'node:http';

export type Req = IncomingMessage;
export type Res = ServerResponse;

export type Ctx = {
  req: Req;
  res: Res;
  url: URL;
  params: Record<string, string>;
};

export type Handler = (ctx: Ctx) => Promise<void> | void;

/** Sends JSON. `cacheSeconds` sets a shared-cache (CDN) lifetime; 0 disables caching. */
export function sendJson(res: Res, status: number, body: unknown, cacheSeconds = 0): void {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader(
    'Cache-Control',
    cacheSeconds > 0 ? `public, s-maxage=${cacheSeconds}, stale-while-revalidate=${cacheSeconds * 5}` : 'no-store',
  );
  res.end(JSON.stringify(body));
}

export function sendError(res: Res, status: number, message: string): void {
  sendJson(res, status, { error: message });
}

/** Open CORS for read-only GET endpoints so other sites and widgets can call them. */
export function setPublicCors(res: Res): void {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  res.setHeader('Access-Control-Max-Age', '86400');
}

export const isMarketType = (t: string): t is 'price' | 'event' => t === 'price' || t === 'event';

export function parseId(raw: string | undefined): number | null {
  if (!raw || !/^\d{1,9}$/.test(raw)) return null;
  const n = Number(raw);
  return n >= 1 ? n : null;
}
