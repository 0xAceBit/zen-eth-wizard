// Pure scoring for the public scorecard. Forecasts are snapshots taken while a market was still open.
export const MIN_SAMPLE = 10;

export type Snapshot = {
  t: number;                 // ms
  probs: number[];           // crowd implied probabilities
  sentiment: number | null;  // 0..100 (price markets) or consensus index (events)
  lean: { option: number; probability: number } | null; // AI lean, 1-based
};

export type ScoreRecord = {
  type: 'price' | 'event';
  id: number;
  category: string;
  options: number;
  winner: number;            // 1-based
  forecastAt: number;
  crowd: { probs: number[]; topOption: number; topProb: number; hit: boolean; brier: number };
  sentiment: { score: number; call: number; hit: boolean | null } | null; // call: 1 up, 2 down, 0 abstain
  ai: { option: number; probability: number; hit: boolean; brier: number } | null;
};

export function scoreMarket(args: { type: 'price' | 'event'; id: number; category: string; options: number; winner: number; snapshot: Snapshot }): ScoreRecord {
  const { snapshot: s, winner, options } = args;
  const probs = s.probs.length === options ? s.probs : Array.from({ length: options }, () => 1 / options);
  let topOption = 1;
  probs.forEach((p, i) => { if (p > probs[topOption - 1]) topOption = i + 1; });
  const brier = probs.reduce((sum, p, i) => sum + (p - (i + 1 === winner ? 1 : 0)) ** 2, 0);

  let sentiment: ScoreRecord['sentiment'] = null;
  if (args.type === 'price' && s.sentiment !== null) {
    const call = s.sentiment >= 55 ? 1 : s.sentiment <= 45 ? 2 : 0;
    sentiment = { score: s.sentiment, call, hit: call === 0 ? null : call === winner };
  }
  let ai: ScoreRecord['ai'] = null;
  if (s.lean) {
    const hit = s.lean.option === winner;
    ai = { option: s.lean.option, probability: s.lean.probability, hit, brier: (s.lean.probability - (hit ? 1 : 0)) ** 2 };
  }
  return {
    type: args.type, id: args.id, category: args.category, options, winner, forecastAt: s.t,
    crowd: { probs, topOption, topProb: probs[topOption - 1], hit: topOption === winner, brier },
    sentiment, ai,
  };
}

const rate = (hits: number, n: number) => (n > 0 ? hits / n : null);
const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);

const BINS = [0, 0.5, 0.6, 0.7, 0.8, 0.9, 1.0001];

export function aggregate(records: ScoreRecord[]) {
  const n = records.length;
  const crowdHits = records.filter((r) => r.crowd.hit).length;
  const baseline = mean(records.map((r) => (r.options - 1) / r.options));

  const sent = records.filter((r) => r.sentiment && r.sentiment.hit !== null);
  const ai = records.filter((r) => r.ai);

  const calibration = BINS.slice(0, -1).map((lo, i) => {
    const hi = BINS[i + 1];
    const inBin = records.filter((r) => r.crowd.topProb >= lo && r.crowd.topProb < hi);
    return {
      range: [lo, Math.min(hi, 1)] as [number, number],
      count: inBin.length,
      predicted: mean(inBin.map((r) => r.crowd.topProb)),
      actual: rate(inBin.filter((r) => r.crowd.hit).length, inBin.length),
    };
  });

  const categories: Record<string, { count: number; crowdHitRate: number | null }> = {};
  for (const r of records) {
    const c = (categories[r.category] ??= { count: 0, crowdHitRate: 0 });
    c.count += 1;
  }
  for (const key of Object.keys(categories)) {
    const rs = records.filter((r) => r.category === key);
    categories[key].crowdHitRate = rate(rs.filter((r) => r.crowd.hit).length, rs.length);
  }

  return {
    ready: n >= MIN_SAMPLE,
    minSample: MIN_SAMPLE,
    settledMarkets: n,
    crowd: { hitRate: rate(crowdHits, n), meanBrier: mean(records.map((r) => r.crowd.brier)), baselineBrier: baseline },
    sentiment: { calls: sent.length, hitRate: rate(sent.filter((r) => r.sentiment!.hit).length, sent.length) },
    ai: { calls: ai.length, hitRate: rate(ai.filter((r) => r.ai!.hit).length, ai.length), meanBrier: mean(ai.map((r) => r.ai!.brier)) },
    calibration,
    categories,
  };
}
