// Small cache and rate-limit layer. Uses Upstash Redis over its REST API when configured
// (UPSTASH_REDIS_REST_URL / _TOKEN, or the KV_REST_API_* names the Vercel integration adds),
// and falls back to per-instance memory so the API still works without it.
// The Vercel integration lets you set a custom prefix (for example STORAGE_KV_REST_API_URL), so the names are matched by suffix.
function findRedisEnv(): { url: string; token: string } {
  const env = process.env;
  const direct = { url: env.UPSTASH_REDIS_REST_URL || env.KV_REST_API_URL || '', token: env.UPSTASH_REDIS_REST_TOKEN || env.KV_REST_API_TOKEN || '' };
  if (direct.url && direct.token) return direct;
  for (const key of Object.keys(env)) {
    const m = key.match(/^(.*?)(UPSTASH_REDIS_REST_URL|KV_REST_API_URL)$/);
    if (!m || !env[key]) continue;
    const prefix = m[1];
    const token = env[`${prefix}UPSTASH_REDIS_REST_TOKEN`] || env[`${prefix}KV_REST_API_TOKEN`] || '';
    if (token) return { url: env[key] as string, token };
  }
  return { url: '', token: '' };
}
const { url: REDIS_URL, token: REDIS_TOKEN } = findRedisEnv();

export const hasRedis = Boolean(REDIS_URL && REDIS_TOKEN);

const memory = new Map<string, { value: string; expires: number }>();

async function redis(command: (string | number)[]): Promise<unknown> {
  const r = await fetch(REDIS_URL, {
    method: 'POST',
    headers: { Authorization: `Bearer ${REDIS_TOKEN}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(command),
  });
  if (!r.ok) throw new Error(`redis ${r.status}`);
  const body = (await r.json()) as { result?: unknown; error?: string };
  if (body.error) throw new Error(body.error);
  return body.result;
}

export async function getJson<T>(key: string): Promise<T | null> {
  try {
    if (hasRedis) {
      const raw = (await redis(['GET', key])) as string | null;
      return raw ? (JSON.parse(raw) as T) : null;
    }
  } catch (e) {
    console.error('cache get failed', e);
  }
  const hit = memory.get(key);
  if (hit && hit.expires > Date.now()) return JSON.parse(hit.value) as T;
  return null;
}

export async function setJson(key: string, value: unknown, ttlSeconds?: number): Promise<void> {
  const raw = JSON.stringify(value);
  try {
    if (hasRedis) {
      await redis(ttlSeconds ? ['SET', key, raw, 'EX', ttlSeconds] : ['SET', key, raw]);
      return;
    }
  } catch (e) {
    console.error('cache set failed', e);
  }
  memory.set(key, { value: raw, expires: Date.now() + (ttlSeconds ?? 3600) * 1000 });
}

/** Returns the cached value when fresh, otherwise runs `fn`, stores the result and returns it. */
export async function cached<T>(key: string, ttlSeconds: number, fn: () => Promise<T>): Promise<T> {
  const hit = await getJson<T>(key);
  if (hit !== null) return hit;
  const value = await fn();
  await setJson(key, value, ttlSeconds);
  return value;
}

export type RateResult = { allowed: boolean; limit: number; remaining: number; resetSeconds: number };

/** Fixed-window limiter per key. Fails open if the store is down so a Redis outage never blocks reads. */
export async function rateLimit(key: string, limit: number, windowSeconds: number): Promise<RateResult> {
  const bucket = `rl:${key}:${Math.floor(Date.now() / 1000 / windowSeconds)}`;
  const resetSeconds = windowSeconds - (Math.floor(Date.now() / 1000) % windowSeconds);
  try {
    let count: number;
    if (hasRedis) {
      count = Number(await redis(['INCR', bucket]));
      if (count === 1) await redis(['EXPIRE', bucket, windowSeconds + 5]);
    } else {
      const hit = memory.get(bucket);
      count = (hit ? Number(hit.value) : 0) + 1;
      memory.set(bucket, { value: String(count), expires: Date.now() + (windowSeconds + 5) * 1000 });
    }
    return { allowed: count <= limit, limit, remaining: Math.max(0, limit - count), resetSeconds };
  } catch {
    return { allowed: true, limit, remaining: limit, resetSeconds };
  }
}
