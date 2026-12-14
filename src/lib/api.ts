import { useEffect, useState } from 'react';

export type ApiState<T> = { data: T | null; loading: boolean; error: string | null };

/** Fetches a Novyn API route once. Failures are returned as state so panels can quietly hide themselves. */
export function useApi<T>(path: string | null): ApiState<T> {
  const [state, setState] = useState<ApiState<T>>({ data: null, loading: Boolean(path), error: null });

  useEffect(() => {
    if (!path) { setState({ data: null, loading: false, error: null }); return; }
    let cancelled = false;
    setState((s) => ({ ...s, loading: true, error: null }));
    fetch(path)
      .then(async (r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        const type = r.headers.get('content-type') ?? '';
        if (!type.includes('application/json')) throw new Error('Not available');
        return (await r.json()) as T;
      })
      .then((data) => { if (!cancelled) setState({ data, loading: false, error: null }); })
      .catch((e: Error) => { if (!cancelled) setState({ data: null, loading: false, error: e.message }); });
    return () => { cancelled = true; };
  }, [path]);

  return state;
}

export type HistoryResponse = {
  type: 'price' | 'event';
  id: number;
  labels: string[];
  points: { t: number; block: number; pools: number[]; probabilities: number[] }[];
  stakeCount: number;
  uniqueStakers: number;
  last24h: number[];
  lastHour: number[];
  coverage: { fromBlock: number; toBlock: number; complete: boolean; source: 'index' | 'window' };
};

export type SentimentComponent = { key: string; label: string; weight: number; score: number | null; detail: string };
export type SentimentResponse = {
  type: 'price' | 'event';
  id: number;
  kind: 'directional' | 'consensus';
  score: number;
  label: string;
  components: SentimentComponent[];
  leader?: string | null;
  updatedAt: string;
};

export type InsightResponse =
  | { status: 'pending'; message: string }
  | {
      status: 'ready';
      headline: string;
      bullets: string[];
      riskFlags: string[];
      lean: { option: number; probability: number } | null;
      newsScore: number;
      confidence: 'low' | 'medium' | 'high';
      sources: { title: string; url: string; source: string }[];
      generatedAt: string;
    };

export type DraftResponse =
  | { status: 'none' }
  | {
      status: 'ready';
      outcome: number;
      confidence: number;
      method: 'price-candle' | 'ai-news';
      reasoning: string;
      evidence: { label: string; url?: string }[];
      autoPropose: boolean;
      needsReview: string | null;
      createdAt: string;
      proposedTx: string | null;
    };

export type MarketMini = { type: 'price' | 'event'; id: number; title: string; category: string; totalPool: number; labels: string[]; impliedProbabilities: number[]; closesAt: string; status: string; url: string };
export type AnalyticsResponse = {
  totals: { markets: number; open: number; totalStaked: number };
  trending: MarketMini[];
  mostContested: MarketMini[];
  closingSoon: MarketMini[];
  movers: { market: MarketMini; option: string; from: number; to: number; delta: number }[];
  byCategory: Record<string, { markets: number; totalPool: number }>;
  updatedAt: string;
};

export type ScorecardResponse = {
  ready: boolean;
  minSample: number;
  settledMarkets: number;
  crowd: { hitRate: number | null; meanBrier: number | null; baselineBrier: number | null };
  sentiment: { calls: number; hitRate: number | null };
  ai: { calls: number; hitRate: number | null; meanBrier: number | null };
  calibration: { range: [number, number]; count: number; predicted: number | null; actual: number | null }[];
  categories: Record<string, { count: number; crowdHitRate: number | null }>;
  recent: { type: string; id: number; category: string; crowdHit: boolean; topProb: number; aiHit: boolean | null }[];
  note: string;
  updatedAt: string;
};

export type MoodResponse = {
  fearAndGreed: { value: number; label: string } | null;
  assets: { asset: string; last: number; change24hPct: number }[];
  updatedAt: string;
};
