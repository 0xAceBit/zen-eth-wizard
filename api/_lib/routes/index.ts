import type { Handler } from '../http.js';
import { sendJson } from '../http.js';
import { detailHandler, listHandler } from './markets.js';
import { historyHandler } from './history.js';
import { openApiDocument } from '../openapi.js';
import { SITE_URL } from '../config.js';

type Route = { method: 'GET' | 'POST'; pattern: RegExp; keys: string[]; handler: Handler };

const routes: Route[] = [];

function add(method: Route['method'], path: string, handler: Handler): void {
  const keys: string[] = [];
  const pattern = new RegExp(
    '^' + path.replace(/:([a-z]+)/gi, (_m, k: string) => { keys.push(k); return '([^/]+)'; }) + '$',
  );
  routes.push({ method, pattern, keys, handler });
}

// ---- Routes -------------------------------------------------------------------------------
add('GET', '/health', ({ res }) => {
  sendJson(res, 200, { ok: true, service: 'novyn-api', time: new Date().toISOString() });
});

// Public, versioned API (read-only). The same handlers back the app.
add('GET', '/v1/markets', listHandler);
add('GET', '/v1/markets/:type/:id', detailHandler);
add('GET', '/v1/history/:type/:id', historyHandler);
add('GET', '/v1/openapi.json', ({ res }) => sendJson(res, 200, openApiDocument(SITE_URL), 600));

export function matchRoute(method: string, path: string) {
  for (const r of routes) {
    if (r.method !== method) continue;
    const m = r.pattern.exec(path);
    if (!m) continue;
    const params: Record<string, string> = {};
    r.keys.forEach((k, i) => { params[k] = decodeURIComponent(m[i + 1]); });
    return { handler: r.handler, params };
  }
  return null;
}
