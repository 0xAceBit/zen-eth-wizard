import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Clock, ExternalLink, Info } from 'lucide-react';
import { formatEther, parseEther } from 'ethers';
import { formatDistanceToNowStrict } from 'date-fns';
import { useWallet } from '../contexts/WalletContext';
import { showToast } from '../components/Toaster';
import FaucetButton from '../components/FaucetButton';
import ErrorBoundary from '../components/ErrorBoundary';
import OddsPanel from '../components/OddsPanel';
import PoolCharts from '../components/PoolCharts';
import SentimentGauge from '../components/SentimentGauge';
import InsightCard from '../components/InsightCard';
import AgentDraftBanner from '../components/AgentDraftBanner';
import { addressUrl, txUrl } from '../config/network';
import { EVENTS_ADDRESS, MIN_EVENT_STAKE } from '../config/events';
import { categoryName, eventStatus, readEventsContract, statusLabel, useEvent, writeEventsContract } from '../lib/events';
import { friendlyError, getReadProvider } from '../lib/wallet';

const BAR_COLORS = ['bg-success', 'bg-primary', 'bg-warning', 'bg-error', 'bg-secondary', 'bg-borderSubtle'];

export default function EventDetail() {
  const { id } = useParams();
  const { event, loading, reload } = useEvent(id);
  const { address, isOnLitVM, balance, connect, switchToLitVM, refreshBalance } = useWallet();
  const [option, setOption] = useState(0);
  const [amount, setAmount] = useState('0.1');
  const [busy, setBusy] = useState<'stake' | 'claim' | 'bond' | null>(null);
  const [mine, setMine] = useState<number[]>([]);
  const [claimable, setClaimable] = useState<bigint>(0n);

  useEffect(() => {
    const n = Number(id);
    if (!address || !event || !Number.isInteger(n)) { setMine([]); setClaimable(0n); return; }
    const c = readEventsContract();
    c.stakesOf(n, address).then((s: bigint[]) => setMine(s.map((v) => parseFloat(formatEther(v))))).catch(() => setMine([]));
    if (event.settled) c.claimable(n, address).then((v: bigint) => setClaimable(v)).catch(() => setClaimable(0n));
    else setClaimable(0n);
  }, [address, event, id]);

  if (!event && loading) return <div className="pt-20 text-center text-textSecondary">Loading event from LitVM…</div>;
  if (!event) {
    return (
      <div className="pt-20 text-center">
        <p className="text-textSecondary">Event not found.</p>
        <Link to="/events" className="text-primary hover:underline">← Back to events</Link>
      </div>
    );
  }

  const status = eventStatus(event);
  const canStake = status === 'open';
  const selectedPool = event.pools[option] ?? 0;
  const potential = parseFloat(amount || '0') > 0
    ? (parseFloat(amount) / (selectedPool + parseFloat(amount))) * (event.totalPool + parseFloat(amount))
    : 0;
  const isCreator = !!address && address.toLowerCase() === event.creator.toLowerCase();
  const bondReady = isCreator && !event.bondClaimed && parseFloat(event.bond) > 0 && (event.settled || Date.now() >= event.closesAt);

  const guard = async () => {
    if (!address) { await connect(); return false; }
    if (!isOnLitVM) { await switchToLitVM(); return false; }
    return true;
  };

  const stake = async () => {
    if (!(await guard())) return;
    const value = parseFloat(amount);
    if (!value || value < MIN_EVENT_STAKE) { showToast(`The minimum stake is ${MIN_EVENT_STAKE} zkLTC`, 'error'); return; }
    setBusy('stake');
    try {
      const bal = await getReadProvider().getBalance(address!);
      if (bal < parseEther(amount)) { showToast('Not enough zkLTC in your wallet. Use the faucet to get more.', 'error'); return; }
      const c = await writeEventsContract();
      const tx = await c.stake(event.id, option, { value: parseEther(amount) });
      showToast(`Stake submitted: ${amount} zkLTC on "${event.options[option]}"`, 'success', txUrl(tx.hash));
      await tx.wait();
      showToast('Confirmed on LitVM', 'success', txUrl(tx.hash));
      await Promise.all([reload(), refreshBalance()]);
    } catch (e: any) {
      showToast(friendlyError(e), 'error');
    } finally {
      setBusy(null);
    }
  };

  const action = async (kind: 'claim' | 'bond') => {
    if (!(await guard())) return;
    setBusy(kind);
    try {
      const c = await writeEventsContract();
      const tx = kind === 'claim' ? await c.claim(event.id) : await c.claimBond(event.id);
      showToast(kind === 'claim' ? 'Claim submitted' : 'Bond refund submitted', 'success', txUrl(tx.hash));
      await tx.wait();
      showToast('Confirmed on LitVM', 'success', txUrl(tx.hash));
      await Promise.all([reload(), refreshBalance()]);
    } catch (e: any) {
      showToast(friendlyError(e), 'error');
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="pt-8 grid lg:grid-cols-3 gap-6">
      <div className="lg:col-span-2">
        <Link to="/events" className="text-sm text-textSecondary hover:text-white flex items-center gap-1 mb-4"><ArrowLeft size={14} /> All events</Link>

        <div className="card p-6">
          <div className="flex items-center justify-between mb-2">
            <span className="chip font-mono">{categoryName(event.category)}</span>
            <span className="flex items-center gap-1 text-sm text-textSecondary">
              <Clock size={14} /> {canStake ? `closes in ${formatDistanceToNowStrict(event.closesAt)}` : statusLabel(event)}
            </span>
          </div>
          <h1 className="text-2xl font-bold mb-4 break-words">{event.question}</h1>

          <div className="space-y-3">
            {event.options.map((o, i) => {
              const pct = event.totalPool ? (event.pools[i] / event.totalPool) * 100 : 0;
              const won = event.settled && event.outcome === i + 1;
              return (
                <button
                  key={i}
                  onClick={() => canStake && setOption(i)}
                  className={`w-full text-left rounded-lg border p-3 transition-colors ${
                    option === i && canStake ? 'border-primary bg-surfaceElevated' : won ? 'border-success bg-surfaceElevated' : 'border-border bg-surface'
                  } ${canStake ? 'hover:border-primary cursor-pointer' : 'cursor-default'}`}
                >
                  <div className="flex justify-between text-sm mb-2">
                    <span className="font-semibold break-words pr-2">{o}{won && <span className="ml-2 chip">Winner</span>}</span>
                    <span className="font-mono text-textSecondary shrink-0">{pct.toFixed(0)}% · {event.pools[i].toFixed(2)} zkLTC</span>
                  </div>
                  <div className="h-2 rounded-full bg-borderSubtle overflow-hidden"><div className={BAR_COLORS[i % BAR_COLORS.length]} style={{ width: `${pct}%`, height: '100%' }} /></div>
                  {mine[i] > 0 && <div className="text-xs font-mono text-primary mt-2">Your stake: {mine[i].toFixed(4)} zkLTC</div>}
                </button>
              );
            })}
          </div>
        </div>

        <ErrorBoundary label="The odds panel">
          <OddsPanel labels={event.options} pools={event.pools} selected={option} stake={parseFloat(amount) || 0} open={canStake} />
        </ErrorBoundary>

        <ErrorBoundary label="The agent draft"><AgentDraftBanner type="event" id={event.id} labels={event.options} settled={event.settled} /></ErrorBoundary>
        <ErrorBoundary label="The history chart"><PoolCharts type="event" id={event.id} /></ErrorBoundary>
        <ErrorBoundary label="The consensus index"><SentimentGauge type="event" id={event.id} /></ErrorBoundary>
        <ErrorBoundary label="The AI note"><InsightCard type="event" id={event.id} labels={event.options} /></ErrorBoundary>

        <div className="card p-6 mt-4">
          <h3 className="font-semibold mb-2 flex items-center gap-2"><Info size={16} className="text-primary" /> Resolution rules</h3>
          <p className="text-sm text-textSecondary whitespace-pre-wrap break-words">{event.rules}</p>
          <p className="text-xs text-textSecondary mt-4">
            Status: <span className="text-white">{statusLabel(event)}</span> · created by{' '}
            <a href={addressUrl(event.creator)} target="_blank" rel="noreferrer" className="font-mono text-primary hover:underline">{event.creator.slice(0, 6)}…{event.creator.slice(-4)}</a>
            {' '}· contract{' '}
            <a href={addressUrl(EVENTS_ADDRESS)} target="_blank" rel="noreferrer" className="font-mono text-primary hover:underline inline-flex items-center gap-1">{EVENTS_ADDRESS.slice(0, 8)}…{EVENTS_ADDRESS.slice(-4)} <ExternalLink size={10} /></a>
          </p>
          <p className="text-[11px] text-textSecondary mt-2">The question, options and rules are written by the creator. A trusted resolver decides the result, and may close an event early once it has happened.</p>
          <div className="flex flex-wrap gap-3 mt-4">
            {event.settled && claimable > 0n && (
              <button onClick={() => action('claim')} disabled={busy !== null} className="btn-success">{busy === 'claim' ? 'Confirming…' : `Claim ${parseFloat(formatEther(claimable)).toFixed(4)} zkLTC`}</button>
            )}
            {bondReady && (
              <button onClick={() => action('bond')} disabled={busy !== null} className="btn-primary">{busy === 'bond' ? 'Confirming…' : `Reclaim bond (${event.bond} zkLTC)`}</button>
            )}
          </div>
        </div>
      </div>

      <aside className="lg:sticky lg:top-20 self-start">
        <div className="card p-6">
          <h3 className="font-semibold mb-4">Place a stake</h3>
          {!canStake ? (
            <p className="text-sm text-textSecondary">{statusLabel(event)}. Staking is closed for this event.</p>
          ) : (
            <>
              <p className="text-sm mb-3">Backing: <span className="font-semibold text-primary break-words">{event.options[option]}</span></p>
              <label className="text-xs text-textSecondary uppercase tracking-wide font-mono">Amount (zkLTC)</label>
              <div className="relative mt-1 mb-3">
                <input type="number" step="0.01" min="0" value={amount} onChange={(e) => setAmount(e.target.value)} className="field pr-20" />
                <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-mono text-primary">zkLTC</span>
              </div>
              <div className="flex gap-2 mb-4">
                {['0.1', '0.5', '1', 'MAX'].map((v) => (
                  <button key={v} onClick={() => setAmount(v === 'MAX' ? balance : v)} className="flex-1 text-xs py-1.5 rounded bg-surface border border-border hover:border-primary font-mono">{v}</button>
                ))}
              </div>
              <div className="text-sm flex justify-between mb-1 text-textSecondary"><span>Wallet</span><span className="font-mono">{balance} zkLTC</span></div>
              <div className="text-sm flex justify-between mb-4"><span>If it wins (at current pools)</span><span className="font-mono text-success">≈ {potential.toFixed(4)} zkLTC</span></div>
              {!address ? (
                <button onClick={connect} className="btn-primary w-full">Connect Wallet</button>
              ) : !isOnLitVM ? (
                <button onClick={switchToLitVM} className="btn-danger w-full">Switch to LitVM</button>
              ) : (
                <button onClick={stake} disabled={busy !== null} className="btn-success w-full">{busy === 'stake' ? 'Confirming…' : `Stake ${amount || '0'} zkLTC`}</button>
              )}
              {address && parseFloat(balance) === 0 && <div className="mt-3"><FaucetButton /></div>}
            </>
          )}
          <p className="text-[11px] text-textSecondary mt-4">Stakes are held by the event contract on LitVM. Winners split the pool pro-rata. If an event is voided, everyone is refunded.</p>
        </div>
      </aside>
    </div>
  );
}
