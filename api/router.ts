import type { IncomingMessage, ServerResponse } from 'node:http';
import { sendError, setPublicCors } from './_lib/http.js';
import { rateLimit } from './_lib/cache.js';
import { matchRoute } from './_lib/routes/index.js';

/**
 * Single serverless function for the whole /api surface (api/router.ts). Keeping everything in one function stays inside
 * Vercel Hobby's function limit. Public, versioned routes live under /api/v1 and are added in later steps.
 */
export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  try {
    const url = new URL(req.url ?? '/', 'http://localhost');
    // vercel.json rewrites every /api/* request to /api/router?p=<original path>, because Vercel does not
    // route nested paths to a single catch-all file. Fall back to the URL path when called directly.
    const helperQuery = (req as { query?: Record<string, string | string[] | undefined> }).query;
    const passed = helperQuery?.p ?? url.searchParams.get('p');
    const passedPath = Array.isArray(passed) ? passed.join('/') : passed;
    url.searchParams.delete('p');
    const path = (passedPath !== undefined && passedPath !== null
      ? '/' + passedPath.replace(/^\/+/, '')
      : url.pathname.replace(/^\/api(\/router)?/, '')
    ).replace(/\/+$/, '') || '/';
    const isPublic = path.startsWith('/v1/') || path === '/health';
    if (isPublic) setPublicCors(res);

    if (req.method === 'OPTIONS') {
      res.statusCode = 204;
      res.end();
      return;
    }

    if (isPublic) {
      const fwd = req.headers['x-forwarded-for'];
      const ip = (Array.isArray(fwd) ? fwd[0] : fwd)?.split(',')[0]?.trim() || req.socket.remoteAddress || 'unknown';
      const rl = await rateLimit(`v1:${ip}`, 120, 60);
      res.setHeader('X-RateLimit-Limit', String(rl.limit));
      res.setHeader('X-RateLimit-Remaining', String(rl.remaining));
      res.setHeader('X-RateLimit-Reset', String(rl.resetSeconds));
      if (!rl.allowed) {
        res.setHeader('Retry-After', String(rl.resetSeconds));
        sendError(res, 429, 'Rate limit exceeded. Try again shortly.');
        return;
      }
    }

    const found = matchRoute(req.method ?? 'GET', path);
    if (!found) {
      sendError(res, 404, 'Not found');
      return;
    }
    await found.handler({ req, res, url, params: found.params });
  } catch (e) {
    console.error('api error', e);
    if (!res.headersSent) sendError(res, 500, 'Internal error');
  }
}
