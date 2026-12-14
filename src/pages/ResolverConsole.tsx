import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Bot, Gavel, Lock } from 'lucide-react';
import { formatDistanceToNowStrict } from 'date-fns';
import { useWallet } from '../contexts/WalletContext';
import { DraftResponse, useApi } from '../lib/api';
import { ApiMarket, approveProposal, lockEvent, resolveDirect, useResolverAccess, voidOutcome } from '../lib/resolver';
import { friendlyError } from '../lib/wallet';
import { txUrl } from '../config/network';
import { showToast } from '../components/Toaster';

function Row({ m, me, onDone }: { m: ApiMarket; me: string; onDone: () => void }) {
  const { data } = useApi<DraftResponse>(`/api/v1/drafts/${m.type}/${m.id}`);
  const [busy, setBusy] = useState(false);
  const isResolver = m.resolver.toLowerCase() === me;
  const draft = data && data.status === 'ready' ? data : null;
  const link = m.type === 'price' ? `/markets/chain-${m.id}` : `/events/${m.id}`;
  const afterClose = Date.now() >= new Date(m.closesAt).getTime();

  const run = async (label: string, fn: () => Promise<{ hash: string; wait: () => Promise<unknown> }>) => {
    setBusy(true);
    try {
      const tx = await fn();
      showToast(`${label} submitted`, 'success', txUrl(tx.hash));
      await tx.wait();
      showToast(`${label} confirmed`, 'success', txUrl(tx.hash));
      onDone();
    } catch (e) {
      showToast(friendlyError(e), 'error');
    } finally {
      setBusy(false);
    }
  };

  const disabled = busy || !isResolver;
  return (
    <div className="card p-5">
      <div className="flex items-start justify-between gap-3 flex-wrap mb-2">
        <div className="min-w-0">
          <Link to={link} className="font-semibold hover:text-primary">{m.title}</Link>
          <div className="text-xs text-textSecondary font-mono mt-1">
            {m.type === 'price' ? 'Price' : m.category} #{m.id} · {m.status} · {afterClose ? `closed ${formatDistanceToNowStrict(new Date(m.closesAt))} ago` : `closes in ${formatDistanceToNowStrict(new Date(m.closesAt))}`}
          </div>
        </div>
        <span className="chip font-mono">{m.totalPool.toFixed(2)} zkLTC</span>
      </div>

      {m.proposedOption && <p className="text-sm mb-1">Agent proposal onchain: <span className="font-semibold">{m.labels[m.proposedOption - 1]}</span></p>}
      {draft && (
        <p className="text-xs text-textSecondary mb-2 flex items-start gap-1"><Bot size={12} className="mt-0.5 shrink-0 text-primary" />
          AI draft: {draft.outcome > 0 ? m.labels[draft.outcome - 1] : 'undetermined'} ({Math.round(draft.confidence * 100)}%). {draft.reasoning}
        </p>
      )}
      {m.rules && <p className="text-xs text-textSecondary mb-3">Rules: {m.rules}</p>}

      {!isResolver && <p className="text-xs text-warning mb-3">Only this market's resolver ({m.resolver.slice(0, 6)}…{m.resolver.slice(-4)}) can settle it. You can review it here.</p>}

      <div className="flex flex-wrap gap-2">
        {m.proposedOption && (
          <button disabled={disabled} onClick={() => run('Approval', () => approveProposal(m, m.proposedOption!))} className="btn-primary text-sm flex items-center gap-1"><Gavel size={14} /> Approve "{m.labels[m.proposedOption - 1]}"</button>
        )}
        {m.type === 'event' && m.status === 'open' && (
          <button disabled={disabled} onClick={() => run('Lock', () => lockEvent(m))} className="btn-ghost text-sm flex items-center gap-1"><Lock size={14} /> Close staking now</button>
        )}
        {(afterClose || m.status === 'locked') && m.labels.map((l, i) => (
          <button key={l} disabled={disabled} onClick={() => run(`Resolve ${l}`, () => resolveDirect(m, i + 1))} className="btn-ghost text-sm">Resolve: {l}</button>
        ))}
        {(afterClose || m.status === 'locked') && (
          <button disabled={disabled} onClick={() => run('Void', () => resolveDirect(m, voidOutcome(m.type)))} className="btn-ghost text-sm">Void and refund</button>
        )}
      </div>
    </div>
  );
}

export default function ResolverConsole() {
  const { address, connect } = useWallet();
  const [tick, setTick] = useState(0);
  const { markets, loading, allowed } = useResolverAccess(address, tick);

  if (!address) {
    return (
      <div className="pt-24 text-center max-w-md mx-auto">
        <p className="text-textSecondary mb-4">Connect a wallet to continue.</p>
        <button onClick={connect} className="btn-primary">Connect Wallet</button>
      </div>
    );
  }
  if (loading) return <div className="pt-24 text-center text-textSecondary">Loading…</div>;
  if (!allowed) {
    return (
      <div className="pt-24 text-center max-w-md mx-auto">
        <h1 className="text-2xl font-bold mb-2">Not available</h1>
        <p className="text-textSecondary mb-4">This page isn't available for your wallet.</p>
        <Link to="/" className="text-primary hover:underline">Back to Novyn</Link>
      </div>
    );
  }

  const me = address.toLowerCase();
  const waiting = markets.filter((m) => m.status === 'closed' || m.status === 'locked');
  const earlyEvents = markets.filter((m) => m.type === 'event' && m.status === 'open');
  const rows = [...waiting, ...earlyEvents];

  return (
    <div className="pt-10 max-w-3xl mx-auto" key={tick}>
      <h1 className="text-3xl font-bold mb-1">Resolver console</h1>
      <p className="text-textSecondary mb-6">Markets waiting for an outcome, with the agent's drafts. Settling is enforced onchain: only each market's own resolver can approve or resolve it.</p>
      {rows.length === 0 ? (
        <div className="card p-8 text-center text-textSecondary">Nothing is waiting for a decision right now.</div>
      ) : (
        <div className="space-y-4">{rows.map((m) => <Row key={`${m.type}:${m.id}`} m={m} me={me} onDone={() => setTick((t) => t + 1)} />)}</div>
      )}
    </div>
  );
}
