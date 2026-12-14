// Pure scoring for the Novyn Sentiment Index (0 to 100). Weights are shown to users, so keep them here.
export type Component = { key: string; label: string; weight: number; score: number | null; detail: string };
export type Sentiment = { score: number; label: string; components: Component[] };

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));
const round1 = (n: number) => Math.round(n * 10) / 10;

/** Weighted average over the components that have data. Missing ones drop out and the rest are rescaled. */
function combine(components: Component[]): number {
  const live = components.filter((c) => c.score !== null);
  const total = live.reduce((s, c) => s + c.weight, 0);
  if (total === 0) return 50;
  return round1(live.reduce((s, c) => s + (c.score as number) * c.weight, 0) / total);
}

export function priceLabel(score: number): string {
  if (score >= 65) return 'Bullish';
  if (score >= 55) return 'Leaning bullish';
  if (score > 45) return 'Neutral';
  if (score > 35) return 'Leaning bearish';
  return 'Bearish';
}

export type PriceInput = {
  upShare: number;      // 0..1 share of the pool on UP
  totalPool: number;    // zkLTC
  up24h: number;        // zkLTC staked on UP in the last 24h
  down24h: number;
  fearGreed: number | null;  // 0..100
  change24hPct: number | null; // asset price change, percent
  news: number | null;  // -1..1 from the AI
};

export function priceSentiment(i: PriceInput): Sentiment {
  const poolWeight = clamp(i.totalPool / 1, 0, 1); // a 1 zkLTC pool counts fully
  const crowd = i.totalPool > 0 ? 50 + 50 * (i.upShare - 0.5) * 2 * poolWeight : null;

  const flow = i.up24h + i.down24h;
  const momentum = flow > 0 ? 50 + 50 * ((i.up24h - i.down24h) / flow) * clamp(flow / 0.5, 0, 1) : null;

  const trend = i.change24hPct === null ? null : 50 + 50 * clamp(i.change24hPct / 5, -1, 1);
  const mood = i.fearGreed === null && trend === null ? null : ((i.fearGreed ?? trend ?? 50) + (trend ?? i.fearGreed ?? 50)) / 2;

  const news = i.news === null ? null : 50 + 50 * clamp(i.news, -1, 1);

  const components: Component[] = [
    { key: 'crowd', label: 'Crowd stakes', weight: 0.4, score: crowd === null ? null : round1(crowd), detail: `${Math.round(i.upShare * 100)}% of the pool is on UP` },
    { key: 'momentum', label: 'Stake momentum (24h)', weight: 0.2, score: momentum === null ? null : round1(momentum), detail: `${i.up24h.toFixed(2)} UP vs ${i.down24h.toFixed(2)} DOWN zkLTC` },
    { key: 'mood', label: 'Market mood', weight: 0.2, score: mood === null ? null : round1(mood), detail: `Fear and Greed ${i.fearGreed ?? 'n/a'}, 24h price ${i.change24hPct === null ? 'n/a' : `${i.change24hPct.toFixed(1)}%`}` },
    { key: 'news', label: 'News tone (AI)', weight: 0.2, score: news === null ? null : round1(news), detail: i.news === null ? 'No AI read yet' : `Tone ${i.news.toFixed(2)} from recent headlines` },
  ];
  const score = combine(components);
  return { score, label: priceLabel(score), components };
}

export type EventInput = {
  labels: string[];
  shares: number[];     // 0..1 per option
  totalPool: number;
  flow24h: number[];    // zkLTC staked per option in the last 24h
  news: number | null;  // 0..1 AI confidence that the leading option is right, or null
};

export function eventLabel(score: number): string {
  if (score >= 75) return 'Strong consensus';
  if (score >= 55) return 'Leaning';
  return 'Contested';
}

/** For events the index measures how settled the crowd is, and which option leads. */
export function eventSentiment(i: EventInput): Sentiment & { leader: string | null } {
  const n = i.shares.length;
  const max = Math.max(0, ...i.shares);
  const leaderIdx = i.totalPool > 0 ? i.shares.indexOf(max) : -1;
  const poolWeight = clamp(i.totalPool / 1, 0, 1);

  const consensus = i.totalPool > 0 && n > 1 ? ((max - 1 / n) / (1 - 1 / n)) * 100 * poolWeight : null;

  const flow = i.flow24h.reduce((a, b) => a + b, 0);
  const momentum = flow > 0 && leaderIdx >= 0 ? (i.flow24h[leaderIdx] / flow) * 100 * clamp(flow / 0.5, 0, 1) : null;

  const news = i.news === null ? null : clamp(i.news, 0, 1) * 100;

  const components: Component[] = [
    { key: 'consensus', label: 'Crowd consensus', weight: 0.6, score: consensus === null ? null : round1(consensus), detail: leaderIdx >= 0 ? `"${i.labels[leaderIdx]}" leads with ${Math.round(max * 100)}%` : 'No stakes yet' },
    { key: 'momentum', label: 'Leader momentum (24h)', weight: 0.2, score: momentum === null ? null : round1(momentum), detail: `${flow.toFixed(2)} zkLTC staked in 24h` },
    { key: 'news', label: 'AI confidence in the leader', weight: 0.2, score: news === null ? null : round1(news), detail: i.news === null ? 'No AI read yet' : `${Math.round(i.news * 100)}% from recent coverage` },
  ];
  const score = combine(components);
  return { score, label: eventLabel(score), components, leader: leaderIdx >= 0 ? i.labels[leaderIdx] : null };
}
