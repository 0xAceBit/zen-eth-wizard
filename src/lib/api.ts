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
