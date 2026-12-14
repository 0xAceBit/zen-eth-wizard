// Free, keyless public data sources. Every function returns null on failure instead of throwing,
// so one slow or blocked source can never take down a route.
export type Asset = 'BTC' | 'ETH' | 'SOL' | 'LTC';
export const ASSETS: Asset[] = ['BTC', 'ETH', 'SOL', 'LTC'];
export const isAsset = (a: string): a is Asset => (ASSETS as string[]).includes(a);

async function getJson<T>(url: string, timeoutMs = 8000): Promise<T | null> {
  try {
    const r = await fetch(url, { signal: AbortSignal.timeout(timeoutMs), headers: { 'User-Agent': 'NovynIntelligence/1.0' } });
    if (!r.ok) return null;
    return (await r.json()) as T;
  } catch {
    return null;
  }
}

export type Candle = { t: number; open: number; high: number; low: number; close: number };

/** The one-minute candle containing `unixSeconds`: Coinbase first, Kraken as a fallback. */
export async function candleAt(asset: Asset, unixSeconds: number): Promise<(Candle & { source: string }) | null> {
  const minute = Math.floor(unixSeconds / 60) * 60;
  const iso = (s: number) => new Date(s * 1000).toISOString();
  const cb = await getJson<number[][]>(
    `https://api.exchange.coinbase.com/products/${asset}-USD/candles?granularity=60&start=${iso(minute)}&end=${iso(minute + 60)}`,
  );
  const hit = cb?.find((c) => c[0] === minute);
  if (hit) return { t: hit[0], low: hit[1], high: hit[2], open: hit[3], close: hit[4], source: 'Coinbase' };

  const pair = asset === 'BTC' ? 'XBTUSD' : `${asset}USD`;
  const kr = await getJson<{ result?: Record<string, (string | number)[][]> }>(
    `https://api.kraken.com/0/public/OHLC?pair=${pair}&interval=1&since=${minute - 1}`,
  );
  const rows = kr?.result ? Object.values(kr.result).find((v) => Array.isArray(v)) : undefined;
  const k = rows?.find((r) => Number(r[0]) === minute);
  if (k) return { t: Number(k[0]), open: Number(k[1]), high: Number(k[2]), low: Number(k[3]), close: Number(k[4]), source: 'Kraken' };
  return null;
}

export type AssetStats = { asset: Asset; last: number; open24h: number; change24hPct: number; high24h: number; low24h: number; rangePct: number };

export async function assetStats(asset: Asset): Promise<AssetStats | null> {
  const s = await getJson<{ open: string; last: string; high: string; low: string }>(`https://api.exchange.coinbase.com/products/${asset}-USD/stats`);
  if (!s) return null;
  const open = parseFloat(s.open), last = parseFloat(s.last), high = parseFloat(s.high), low = parseFloat(s.low);
  if (![open, last, high, low].every(Number.isFinite) || open <= 0) return null;
  return { asset, last, open24h: open, change24hPct: ((last - open) / open) * 100, high24h: high, low24h: low, rangePct: ((high - low) / open) * 100 };
}

export type FearGreed = { value: number; label: string };

export async function fearAndGreed(): Promise<FearGreed | null> {
  const f = await getJson<{ data?: { value: string; value_classification: string }[] }>('https://api.alternative.me/fng/?limit=1');
  const d = f?.data?.[0];
  const v = d ? parseInt(d.value, 10) : NaN;
  return Number.isFinite(v) ? { value: v, label: d!.value_classification } : null;
}

export type Headline = { title: string; source: string; url: string; published: string };

const decode = (s: string) =>
  s.replace(/<!\[CDATA\[|\]\]>/g, '').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").trim();

/** Recent headlines from Google News RSS. Always treat the text as untrusted data. */
export async function newsHeadlines(query: string, limit = 8): Promise<Headline[]> {
  try {
    const r = await fetch(`https://news.google.com/rss/search?q=${encodeURIComponent(query)}&hl=en-US&gl=US&ceid=US:en`, {
      signal: AbortSignal.timeout(8000),
      headers: { 'User-Agent': 'NovynIntelligence/1.0' },
    });
    if (!r.ok) return [];
    const xml = await r.text();
    const items = xml.split('<item>').slice(1, limit + 1);
    return items.map((it) => {
      const pick = (tag: string) => decode(it.match(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)</${tag}>`))?.[1] ?? '');
      return { title: pick('title').slice(0, 200), source: pick('source').slice(0, 80), url: pick('link'), published: pick('pubDate') };
    }).filter((h) => h.title && h.url.startsWith('http'));
  } catch {
    return [];
  }
}
