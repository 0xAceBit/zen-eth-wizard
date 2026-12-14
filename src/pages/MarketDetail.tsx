import { useEffect, useMemo, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { ArrowLeft, TrendingUp, TrendingDown, Clock, Users, ExternalLink } from 'lucide-react';
import { LineChart, Line, ResponsiveContainer, YAxis, Tooltip } from 'recharts';
import { formatEther, parseEther } from 'ethers';
import { formatDistanceToNowStrict } from 'date-fns';
import { getMarket, priceHistory } from '../data/markets';
import type { Market } from '../data/markets';
import { MARKETS_ADDRESS, SIDE_DOWN, SIDE_UP } from '../config/contract';
import { outcomeLabel, readContract, useOnchainMarket, writeContract } from '../lib/markets';
import { useWallet } from '../contexts/WalletContext';
import ErrorBoundary from '../components/ErrorBoundary';
import OddsPanel from '../components/OddsPanel';
import PoolCharts from '../components/PoolCharts';
import SentimentGauge from '../components/SentimentGauge';
import InsightCard from '../components/InsightCard';
import AgentDraftBanner from '../components/AgentDraftBanner';
import { friendlyError, getAuthorizedSigner, getProvider, getReadProvider } from '../lib/wallet';
import { ESCROW_ADDRESS, ESCROW_IS_PLACEHOLDER } from '../config/markets';
import { txUrl, addressUrl } from '../config/network';
import FaucetButton from '../components/FaucetButton';
import { showToast } from '../components/Toaster';

type Side = 'UP' | 'DOWN';

export default function MarketDetail() {
  const { id } = useParams();
  const staticMarket = id ? getMarket(id) : undefined;
  const { market: chainMarket, loading: chainLoading, reload: reloadChain } = useOnchainMarket(id);
  const market: Market | undefined = staticMarket ?? chainMarket ?? undefined;
  const onchain = !staticMarket && chainMarket ? chainMarket : null;
  const { address, isOnLitVM, balance, connect, switchToLitVM, refreshBalance } = useWallet();
  const [side, setSide] = useState<Side>('UP');
  const [amount, setAmount] = useState('0.1');
  const [submitting, setSubmitting] = useState(false);
  const [claimable, setClaimable] = useState<bigint>(0n);
  const [busyAction, setBusyAction] = useState<'claim' | 'bond' | null>(null);

  const history = useMemo(() => market ? priceHistory(market.asset, market.currentPrice) : [], [market]);

  useEffect(() => {
    if (!onchain || !address || !onchain.settled) { setClaimable(0n); return; }
    readContract().claimable(onchain.onchainId, address).then((v: bigint) => setClaimable(v)).catch(() => setClaimable(0n));
  }, [onchain, address]);

  const runAction = async (kind: 'claim' | 'bond') => {
    if (!onchain) return;
    if (!address) { await connect(); return; }
    if (!isOnLitVM) { await switchToLitVM(); return; }
    setBusyAction(kind);
    try {
      const c = await writeContract();
      const tx = kind === 'claim' ? await c.claim(onchain.onchainId) : await c.claimBond(onchain.onchainId);
      showToast(kind === 'claim' ? 'Claim submitted' : 'Bond refund submitted', 'success', txUrl(tx.hash));
      await tx.wait();
      showToast('Confirmed on LitVM', 'success', txUrl(tx.hash));
      await Promise.all([reloadChain(), refreshBalance()]);
    } catch (e: any) {
      showToast(friendlyError(e), 'error');
    } finally {
      setBusyAction(null);
    }
  };

  if (!market && chainLoading) {
    return <div className="pt-20 text-center text-textSecondary">Loading market from LitVM…</div>;
  }

  if (!market) {
    return (
      <div className="pt-20 text-center">
        <p className="text-textSecondary">Market not found.</p>
        <Link to="/markets" className="text-primary hover:underline">← Back to markets</Link>
      </div>
    );
  }

  const totalPool = market.totalUpStake + market.totalDownStake;
  const upOdds = market.totalUpStake > 0 ? totalPool / market.totalUpStake : 2;
  const downOdds = market.totalDownStake > 0 ? totalPool / market.totalDownStake : 2;
  const potentialReturn = parseFloat(amount || '0') * (side === 'UP' ? upOdds : downOdds);

  const placeStake = async () => {
    if (!address) { await connect(); return; }
    if (!isOnLitVM) { await switchToLitVM(); return; }
    const parsed = parseFloat(amount);
    if (!parsed || parsed <= 0) { showToast('Enter an amount of zkLTC to stake', 'error'); return; }
    const provider = getProvider();
    if (!provider) { showToast('No wallet provider', 'error'); return; }

    if (onchain) {
      if (onchain.settled || Date.now() >= onchain.expiresAt) { showToast('Staking is closed for this market', 'error'); return; }
      if (parsed < 0.0001) { showToast('The minimum stake is 0.0001 zkLTC', 'error'); return; }
      setSubmitting(true);
      try {
        const bal = await getReadProvider().getBalance(address);
        if (bal < parseEther(amount)) {
          showToast('Not enough zkLTC in your wallet. Use the faucet to get more.', 'error');
          return;
        }
        const c = await writeContract();
        const tx = await c.stake(onchain.onchainId, side === 'UP' ? SIDE_UP : SIDE_DOWN, { value: parseEther(amount) });
        showToast(`Stake submitted: ${amount} zkLTC ${side}`, 'success', txUrl(tx.hash));
        await tx.wait();
        showToast('Confirmed on LitVM', 'success', txUrl(tx.hash));
        await Promise.all([reloadChain(), refreshBalance()]);
      } catch (e: any) {
        showToast(friendlyError(e), 'error');
      } finally {
        setSubmitting(false);
      }
      return;
    }

    setSubmitting(true);
    try {
      const signer = await getAuthorizedSigner();
      const tx = await signer.sendTransaction({
        to: ESCROW_ADDRESS,
        value: parseEther(amount),
        // Encode side as a tiny data hint; real contracts would route by selector.
        data: '0x' + Buffer.from(`${market.id}:${side}`).toString('hex'),
      });
      showToast(`Stake submitted: ${amount} zkLTC ${side}`, 'success', txUrl(tx.hash));
      await tx.wait();

      // Save position to localStorage
      try {
        const localKey = `novyn_positions_${address.toLowerCase()}`;
        const existingRaw = localStorage.getItem(localKey);
        const existing = existingRaw ? JSON.parse(existingRaw) : [];
        const newPos = {
          id: market.id,
          side: side,
          amount: parsed,
          txHash: tx.hash,
          timestamp: Date.now()
        };
        localStorage.setItem(localKey, JSON.stringify([newPos, ...existing]));
      } catch (err) {
        console.error('Failed to save position locally:', err);
      }

      showToast(`Confirmed on LitVM ✓`, 'success', txUrl(tx.hash));
    } catch (e: any) {
      showToast(friendlyError(e), 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="pt-8 grid lg:grid-cols-3 gap-6">
      <div className="lg:col-span-2">
        <Link to="/markets" className="text-sm text-textSecondary hover:text-white flex items-center gap-1 mb-4">
          <ArrowLeft size={14} /> All markets
        </Link>

        <div className="card p-6">
          <div className="flex items-center justify-between mb-2">
            <span className="chip font-mono">{market.asset}/USD</span>
            <span className="flex items-center gap-1 text-sm text-textSecondary">
              <Clock size={14} /> closes in {formatDistanceToNowStrict(market.expiresAt)}
            </span>
          </div>
          <h1 className="text-2xl font-bold mb-2">{market.question}</h1>
          <div className="flex gap-6 text-sm font-mono text-textSecondary mb-6">
            <div>Strike <span className="text-white text-base">${market.strikePrice.toLocaleString()}</span></div>
            <div>Current <span className="text-white text-base">${market.currentPrice.toLocaleString()}</span></div>
            <div className="flex items-center gap-1"><Users size={12} /> {market.participants}</div>
          </div>

          <div className="h-64 -mx-2">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={history}>
                <YAxis domain={['dataMin', 'dataMax']} hide />
                <Tooltip
                  contentStyle={{ background: '#171717', border: '1px solid #2F2F2F', borderRadius: 8 }}
                  labelStyle={{ color: '#A3A3A3' }}
                  formatter={(v: any) => [`$${Number(v).toLocaleString()}`, 'Price']}
                />
                <Line type="monotone" dataKey="price" stroke="#00C076" strokeWidth={2} dot={false} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="card p-6 mt-4">
          <h3 className="font-semibold mb-3">Pool composition</h3>
          <div className="flex gap-1 h-3 rounded-full overflow-hidden mb-3">
            <div className="bg-success" style={{ width: `${totalPool ? (market.totalUpStake / totalPool) * 100 : 50}%` }} />
            <div className="bg-error" style={{ width: `${totalPool ? (market.totalDownStake / totalPool) * 100 : 50}%` }} />
          </div>
          <div className="grid grid-cols-2 gap-4 text-sm font-mono">
            <div className="flex items-center gap-2 text-success"><TrendingUp size={14} /> UP {market.totalUpStake.toFixed(2)} zkLTC · {upOdds.toFixed(2)}x</div>
            <div className="flex items-center gap-2 text-error justify-end"><TrendingDown size={14} /> DOWN {market.totalDownStake.toFixed(2)} zkLTC · {downOdds.toFixed(2)}x</div>
          </div>
          <p className="text-xs text-textSecondary mt-4">
            {onchain ? 'Contract' : 'Escrow'}: <a href={addressUrl(onchain ? MARKETS_ADDRESS : ESCROW_ADDRESS)} target="_blank" rel="noreferrer" className="font-mono text-primary hover:underline inline-flex items-center gap-1">{(onchain ? MARKETS_ADDRESS : ESCROW_ADDRESS).slice(0,10)}…{(onchain ? MARKETS_ADDRESS : ESCROW_ADDRESS).slice(-6)} <ExternalLink size={10} /></a>
            {!onchain && ESCROW_IS_PLACEHOLDER && <span className="ml-2 chip" style={{background:'rgba(245,158,11,0.12)', color:'#fbbf24', borderColor:'rgba(245,158,11,0.3)'}}>testnet placeholder</span>}
          </p>
        </div>

        <ErrorBoundary label="The odds panel">
          <OddsPanel
            labels={['UP', 'DOWN']}
            pools={[market.totalUpStake, market.totalDownStake]}
            selected={side === 'UP' ? 0 : 1}
            stake={parseFloat(amount) || 0}
            open={onchain ? !onchain.settled && Date.now() < onchain.expiresAt : Date.now() < market.expiresAt}
          />
        </ErrorBoundary>

        {onchain && (
          <>
            <ErrorBoundary label="The agent draft"><AgentDraftBanner type="price" id={onchain.onchainId} labels={['UP', 'DOWN']} settled={onchain.settled} /></ErrorBoundary>
            <ErrorBoundary label="The history chart"><PoolCharts type="price" id={onchain.onchainId} /></ErrorBoundary>
            <ErrorBoundary label="The sentiment index"><SentimentGauge type="price" id={onchain.onchainId} /></ErrorBoundary>
            <ErrorBoundary label="The AI note"><InsightCard type="price" id={onchain.onchainId} labels={['UP', 'DOWN']} /></ErrorBoundary>
          </>
        )}

        {onchain && (
          <div className="card p-6 mt-4">
            <h3 className="font-semibold mb-1">Status: {outcomeLabel(onchain)}</h3>
            <p className="text-xs text-textSecondary mb-4">
              Created by <a href={addressUrl(onchain.creator)} target="_blank" rel="noreferrer" className="font-mono text-primary hover:underline">{onchain.creator.slice(0, 6)}…{onchain.creator.slice(-4)}</a>
              {' '}· an agent proposes the result after expiry and the resolver approves it.
            </p>
            <div className="flex flex-wrap gap-3">
              {onchain.settled && claimable > 0n && (
                <button onClick={() => runAction('claim')} disabled={busyAction !== null} className="btn-success">
                  {busyAction === 'claim' ? 'Confirming…' : `Claim ${parseFloat(formatEther(claimable)).toFixed(4)} zkLTC`}
                </button>
              )}
              {address && address.toLowerCase() === onchain.creator.toLowerCase() && !onchain.bondClaimed && parseFloat(onchain.bond) > 0 && Date.now() >= onchain.expiresAt && (
                <button onClick={() => runAction('bond')} disabled={busyAction !== null} className="btn-primary">
                  {busyAction === 'bond' ? 'Confirming…' : `Reclaim bond (${onchain.bond} zkLTC)`}
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Stake panel */}
      <aside className="lg:sticky lg:top-20 self-start">
        <div className="card p-6">
          <h3 className="font-semibold mb-4">Place a stake</h3>

          <div className="grid grid-cols-2 gap-2 mb-4">
            <button
              onClick={() => setSide('UP')}
              className={`py-3 rounded-lg font-semibold flex items-center justify-center gap-2 transition ${
                side === 'UP' ? 'bg-success text-white' : 'bg-surface text-textSecondary border border-border hover:text-success'
              }`}
            >
              <TrendingUp size={16} /> UP · {upOdds.toFixed(2)}x
            </button>
            <button
              onClick={() => setSide('DOWN')}
              className={`py-3 rounded-lg font-semibold flex items-center justify-center gap-2 transition ${
                side === 'DOWN' ? 'bg-error text-white' : 'bg-surface text-textSecondary border border-border hover:text-error'
              }`}
            >
              <TrendingDown size={16} /> DOWN · {downOdds.toFixed(2)}x
            </button>
          </div>

          <label className="text-xs text-textSecondary uppercase tracking-wide font-mono">Amount (zkLTC)</label>
          <div className="relative mt-1 mb-3">
            <input
              type="number"
              step="0.01"
              min="0"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              className="field pr-20"
            />
            <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-mono text-primary">zkLTC</span>
          </div>
          <div className="flex gap-2 mb-4">
            {['0.1', '0.5', '1', 'MAX'].map((v) => (
              <button
                key={v}
                onClick={() => setAmount(v === 'MAX' ? balance : v)}
                className="flex-1 text-xs py-1.5 rounded bg-surface border border-border hover:border-primary font-mono"
              >
                {v}
              </button>
            ))}
          </div>

          <div className="text-sm flex justify-between mb-1 text-textSecondary">
            <span>Wallet</span>
            <span className="font-mono">{balance} zkLTC</span>
          </div>
          <div className="text-sm flex justify-between mb-4">
            <span>If you win</span>
            <span className="font-mono text-success">≈ {potentialReturn.toFixed(4)} zkLTC</span>
          </div>

          {!address ? (
            <button onClick={connect} className="btn-primary w-full">Connect Wallet</button>
          ) : !isOnLitVM ? (
            <button onClick={switchToLitVM} className="btn-danger w-full">Switch to LitVM</button>
          ) : (
            <button onClick={placeStake} disabled={submitting} className={`w-full ${side === 'UP' ? 'btn-success' : 'btn-danger'}`}>
              {submitting ? 'Confirming…' : `Stake ${amount || '0'} zkLTC ${side}`}
            </button>
          )}

          {address && parseFloat(balance) === 0 && (
            <div className="mt-3"><FaucetButton /></div>
          )}

          <p className="text-[11px] text-textSecondary mt-4">
            Stakes are sent as native zkLTC to the market escrow on LitVM. Winners split the pool pro-rata at resolution.
          </p>
        </div>
      </aside>
    </div>
  );
}
