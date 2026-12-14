import { Sparkles, ExternalLink } from 'lucide-react';
import { formatDistanceToNowStrict } from 'date-fns';
import { InsightResponse, useApi } from '../lib/api';

/** Stored AI note for a market. The note is prepared hourly in the background, never on page load. */
export default function InsightCard({ type, id, labels }: { type: 'price' | 'event'; id: number; labels: string[] }) {
  const { data, loading, error } = useApi<InsightResponse>(`/api/v1/insight/${type}/${id}`);
  if (error || loading || !data) return null;

  if (data.status === 'pending') {
    return (
      <div className="card p-5 mt-4 text-sm text-textSecondary flex items-center gap-2">
        <Sparkles size={16} className="text-primary shrink-0" /> The AI note for this market is being prepared. It refreshes hourly.
      </div>
    );
  }

  return (
    <div className="card p-6 mt-4">
      <h3 className="font-semibold flex items-center gap-2 mb-2"><Sparkles size={16} className="text-primary" /> AI market note</h3>
      <p className="font-medium mb-3">{data.headline}</p>
      <ul className="list-disc pl-5 space-y-1.5 text-sm text-textSecondary mb-3">
        {data.bullets.map((b, i) => <li key={i}>{b}</li>)}
      </ul>
      <div className="flex flex-wrap gap-2 mb-3">
        <span className="chip font-mono">Confidence: {data.confidence}</span>
        {data.lean && <span className="chip font-mono">Leans: {labels[data.lean.option - 1] ?? `option ${data.lean.option}`} ({Math.round(data.lean.probability * 100)}%)</span>}
        {data.riskFlags.map((f) => <span key={f} className="chip" style={{ background: 'rgba(245,158,11,0.12)', color: '#fbbf24', borderColor: 'rgba(245,158,11,0.3)' }}>{f}</span>)}
      </div>
      {data.sources.length > 0 && (
        <ul className="text-xs space-y-1 mb-3">
          {data.sources.map((s) => (
            <li key={s.url}><a href={s.url} target="_blank" rel="noreferrer noopener" className="text-primary hover:underline inline-flex items-center gap-1">{s.title.slice(0, 90)} <ExternalLink size={10} /></a> <span className="text-textSecondary">{s.source}</span></li>
          ))}
        </ul>
      )}
      <p className="text-[11px] text-textSecondary">
        AI-generated from public headlines and market data, updated {formatDistanceToNowStrict(new Date(data.generatedAt), { addSuffix: true })}. It can be wrong. Not financial advice.
      </p>
    </div>
  );
}
