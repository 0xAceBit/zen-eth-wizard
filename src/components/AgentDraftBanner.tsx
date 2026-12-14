import { Bot, ExternalLink } from 'lucide-react';
import { DraftResponse, useApi } from '../lib/api';
import { txUrl } from '../config/network';

/** Shows the agent's proposed outcome for a closed market that is waiting for the resolver. */
export default function AgentDraftBanner({ type, id, labels, settled }: { type: 'price' | 'event'; id: number; labels: string[]; settled: boolean }) {
  const { data, error } = useApi<DraftResponse>(settled ? null : `/api/v1/drafts/${type}/${id}`);
  if (settled || error || !data || data.status !== 'ready') return null;

  const pick = data.outcome > 0 ? labels[data.outcome - 1] : null;
  return (
    <div className="card p-5 mt-4 border-primary/30">
      <h3 className="font-semibold flex items-center gap-2 mb-1"><Bot size={16} className="text-primary" /> AI agent draft</h3>
      <p className="text-sm mb-2">
        {pick ? <>Proposed outcome: <span className="font-semibold">{pick}</span> ({Math.round(data.confidence * 100)}% confidence).</> : 'The agent could not settle this one.'}{' '}
        <span className="text-textSecondary">
          {data.proposedTx ? 'Posted onchain. Waiting for the resolver to approve.' : data.needsReview ? `Needs human review: ${data.needsReview}.` : 'Not posted yet.'}
        </span>
      </p>
      <p className="text-xs text-textSecondary mb-2">{data.reasoning}</p>
      {data.evidence.length > 0 && (
        <ul className="text-xs space-y-1">
          {data.evidence.map((e, i) => (
            <li key={i}>{e.url ? <a href={e.url} target="_blank" rel="noreferrer noopener" className="text-primary hover:underline">{e.label}</a> : e.label}</li>
          ))}
        </ul>
      )}
      {data.proposedTx && <a href={txUrl(data.proposedTx)} target="_blank" rel="noreferrer" className="text-xs text-primary hover:underline inline-flex items-center gap-1 mt-2">Proposal transaction <ExternalLink size={10} /></a>}
      <p className="text-[11px] text-textSecondary mt-3">Only the resolver can settle a market. The draft never moves funds.</p>
    </div>
  );
}
