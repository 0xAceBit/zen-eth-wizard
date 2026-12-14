import { Gauge } from 'lucide-react';
import { SentimentResponse, useApi } from '../lib/api';

const tone = (s: number) => (s >= 55 ? 'text-success' : s <= 45 ? 'text-error' : 'text-warning');

/** Sentiment Index with the weight breakdown. Hides itself if the API is unavailable. */
export default function SentimentGauge({ type, id }: { type: 'price' | 'event'; id: number }) {
  const { data, loading, error } = useApi<SentimentResponse>(`/api/v1/sentiment/${type}/${id}`);
  if (error) return null;
  if (loading || !data) return <div className="card p-6 mt-4 text-sm text-textSecondary">Loading sentiment…</div>;

  const directional = data.kind === 'directional';
  return (
    <div className="card p-6 mt-4">
      <div className="flex items-center justify-between mb-3 gap-2 flex-wrap">
        <h3 className="font-semibold flex items-center gap-2"><Gauge size={16} className="text-primary" /> {directional ? 'Sentiment Index' : 'Consensus Index'}</h3>
        <span className={`font-mono text-sm font-semibold ${directional ? tone(data.score) : 'text-white'}`}>{data.label}</span>
      </div>

      <div className="flex items-end gap-3 mb-3">
        <div className={`text-4xl font-bold font-mono ${directional ? tone(data.score) : 'text-white'}`}>{Math.round(data.score)}</div>
        <div className="text-xs text-textSecondary pb-1">out of 100{!directional && data.leader ? ` · leader: ${data.leader}` : ''}</div>
      </div>
      <div className="relative h-2 rounded-full bg-borderSubtle mb-5">
        <div className="absolute inset-y-0 left-0 rounded-full bg-primary/40" style={{ width: `${Math.min(100, Math.max(0, data.score))}%` }} />
        <div className="absolute -top-1 h-4 w-1 rounded bg-white" style={{ left: `calc(${Math.min(100, Math.max(0, data.score))}% - 2px)` }} />
      </div>

      <div className="space-y-2.5">
        {data.components.map((c) => (
          <div key={c.key} className="text-xs">
            <div className="flex justify-between font-mono">
              <span className="text-textSecondary">{c.label} <span className="text-textSecondary/60">({Math.round(c.weight * 100)}%)</span></span>
              <span>{c.score === null ? 'no data' : Math.round(c.score)}</span>
            </div>
            <div className="text-[11px] text-textSecondary/70">{c.detail}</div>
          </div>
        ))}
      </div>
      <p className="text-[11px] text-textSecondary mt-4">
        {directional ? 'Above 50 leans UP, below 50 leans DOWN.' : 'Higher means the crowd agrees on one option.'} Components without data are left out and the rest rescaled. Informational only, not advice.
      </p>
    </div>
  );
}
