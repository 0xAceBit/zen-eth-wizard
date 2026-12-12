import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, ShieldCheck, Ticket } from 'lucide-react';
import { formatEther } from 'ethers';
import { useWallet } from '../contexts/WalletContext';
import { showToast } from '../components/Toaster';
import FaucetButton from '../components/FaucetButton';
import { txUrl } from '../config/network';
import { friendlyError, getReadProvider } from '../lib/wallet';
import { MARKETS_DEPLOYED, MAX_DURATION_SECONDS, MIN_DURATION_SECONDS } from '../config/contract';
import { ASSET_LIST, CHAIN_ID_PREFIX, encodeAsset, readContract, toOnchainPrice, writeContract } from '../lib/markets';
import type { Asset } from '../data/markets';

type Quote = { required: bigint; holdsNft: boolean; feeBps: bigint };

const toLocalInput = (d: Date) => {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
};

export default function CreateMarket() {
  const { address, isOnLitVM, connect, switchToLitVM, balance, refreshBalance } = useWallet();
  const navigate = useNavigate();
  const [asset, setAsset] = useState<Asset>('BTC');
  const [strike, setStrike] = useState('');
  const [expiry, setExpiry] = useState(() => toLocalInput(new Date(Date.now() + 7 * 24 * 3600 * 1000)));
  const [quote, setQuote] = useState<Quote | null>(null);
  const [quoteError, setQuoteError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!MARKETS_DEPLOYED || !address) { setQuote(null); return; }
    let cancelled = false;
    (async () => {
      try {
        const c = readContract();
        const [q, feeBps] = await Promise.all([c.quoteCreation(address), c.creationFeeBps()]);
        if (!cancelled) {
          setQuote({ required: q.requiredValue, holdsNft: q.holdsNft, feeBps });
          setQuoteError(null);
        }
      } catch (e: any) {
        if (!cancelled) setQuoteError(e?.shortMessage || e?.message || 'Could not read creation requirements');
      }
    })();
    return () => { cancelled = true; };
  }, [address]);

  const split = useMemo(() => {
    if (!quote || quote.holdsNft) return null;
    const fee = (quote.required * quote.feeBps) / 10000n;
    return { fee, bond: quote.required - fee };
  }, [quote]);

  const strikeNum = parseFloat(strike);
  const expiryMs = new Date(expiry).getTime();
  const secondsAhead = (expiryMs - Date.now()) / 1000;
  const strikeValid = Number.isFinite(strikeNum) && strikeNum > 0 && strikeNum < 1e10;
  const expiryValid = secondsAhead > MIN_DURATION_SECONDS + 60 && secondsAhead < MAX_DURATION_SECONDS - 60;
  const enoughBalance = !quote || quote.holdsNft || parseFloat(balance) >= parseFloat(formatEther(quote.required));

  const submit = async () => {
    if (!address) { await connect(); return; }
    if (!isOnLitVM) { await switchToLitVM(); return; }
    if (!quote) return;
    if (!strikeValid) { showToast('Enter a valid strike price in USD', 'error'); return; }
    if (!expiryValid) { showToast('Expiry must be between 1 hour and 1 year from now', 'error'); return; }
    setSubmitting(true);
    try {
      if (!quote.holdsNft) {
        const bal = await getReadProvider().getBalance(address);
        if (bal < quote.required) {
          showToast('Not enough zkLTC for the creation deposit. Use the faucet to get more.', 'error');
          return;
        }
      }
      const c = await writeContract();
      const tx = await c.createMarket(
        encodeAsset(asset),
        toOnchainPrice(strikeNum),
        BigInt(Math.floor(expiryMs / 1000)),
        { value: quote.holdsNft ? 0n : quote.required },
      );
      showToast('Market creation submitted', 'success', txUrl(tx.hash));
      const receipt = await tx.wait();
      let newId: string | null = null;
      for (const log of receipt?.logs ?? []) {
        try {
          const parsed = c.interface.parseLog(log);
          if (parsed?.name === 'MarketCreated') newId = parsed.args.id.toString();
        } catch { /* not our event */ }
      }
      showToast('Market created on LitVM', 'success', txUrl(tx.hash));
      void refreshBalance();
      navigate(newId ? `/markets/${CHAIN_ID_PREFIX}${newId}` : '/markets');
    } catch (e: any) {
      showToast(friendlyError(e), 'error');
    } finally {
      setSubmitting(false);
    }
  };

  if (!MARKETS_DEPLOYED) {
    return (
      <div className="pt-10 max-w-xl">
        <Link to="/markets" className="text-sm text-textSecondary hover:text-white flex items-center gap-1 mb-4"><ArrowLeft size={14} /> All markets</Link>
        <div className="card p-6">
          <h1 className="text-2xl font-bold mb-2">Create a market</h1>
          <p className="text-textSecondary text-sm">
            Market creation turns on once the NovynMarkets contract is deployed to LitVM and its address is set as
            <span className="font-mono text-primary"> VITE_MARKETS_ADDRESS</span>.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="pt-10 max-w-xl">
      <Link to="/markets" className="text-sm text-textSecondary hover:text-white flex items-center gap-1 mb-4"><ArrowLeft size={14} /> All markets</Link>
      <div className="card p-6">
        <h1 className="text-2xl font-bold mb-1">Create a market</h1>
        <p className="text-sm text-textSecondary mb-2">Ask whether an asset will be at or above a price when the market expires.</p>
        <p className="text-sm text-textSecondary mb-6">Want to ask about politics, sports or a crypto event instead? <Link to="/create-event" className="text-primary hover:underline">Create an event market</Link>.</p>

        <label className="text-xs text-textSecondary uppercase tracking-wide font-mono">Asset</label>
        <div className="grid grid-cols-4 gap-2 mt-1 mb-4">
          {ASSET_LIST.map((a) => (
            <button
              key={a}
              onClick={() => setAsset(a)}
              className={`py-2 rounded-lg text-sm font-mono transition-colors ${
                asset === a ? 'bg-primary text-white' : 'bg-surface text-textSecondary border border-border hover:text-white'
              }`}
            >
              {a}
            </button>
          ))}
        </div>

        <label className="text-xs text-textSecondary uppercase tracking-wide font-mono">Strike price (USD)</label>
        <input type="number" min="0" step="any" value={strike} onChange={(e) => setStrike(e.target.value)} placeholder="120000" className="field mt-1 mb-4" />

        <label className="text-xs text-textSecondary uppercase tracking-wide font-mono">Expires</label>
        <input type="datetime-local" value={expiry} onChange={(e) => setExpiry(e.target.value)} className="field mt-1 mb-1" />
        <p className="text-[11px] text-textSecondary mb-5">Between 1 hour and 1 year from now. Staking closes at expiry.</p>

        <div className="rounded-lg border border-border bg-surface p-4 mb-5 text-sm">
          {!address && <p className="text-textSecondary">Connect your wallet to see what creating a market costs you.</p>}
          {address && quoteError && <p className="text-error">{quoteError}</p>}
          {address && !quoteError && !quote && <p className="text-textSecondary">Checking your access…</p>}
          {quote?.holdsNft && (
            <p className="flex items-start gap-2 text-success"><Ticket size={16} className="mt-0.5 shrink-0" /> Your wallet has free market creation. No deposit or fee, you only pay network gas.</p>
          )}
          {quote && !quote.holdsNft && split && (
            <div>
              <p className="flex items-start gap-2 mb-2"><ShieldCheck size={16} className="mt-0.5 shrink-0 text-primary" /> Creating a market needs a deposit of <span className="font-mono">{formatEther(quote.required)} zkLTC</span>.</p>
              <div className="text-xs font-mono text-textSecondary space-y-1">
                <div className="flex justify-between"><span>Creation fee</span><span>{formatEther(split.fee)} zkLTC</span></div>
                <div className="flex justify-between"><span>Refundable bond</span><span>{formatEther(split.bond)} zkLTC</span></div>
              </div>
              <p className="text-[11px] text-textSecondary mt-2">You can reclaim the bond from the market page any time after it expires.</p>
            </div>
          )}
        </div>

        {!address ? (
          <button onClick={connect} className="btn-primary w-full">Connect Wallet</button>
        ) : !isOnLitVM ? (
          <button onClick={switchToLitVM} className="btn-danger w-full">Switch to LitVM</button>
        ) : (
          <button onClick={submit} disabled={submitting || !quote || !strikeValid || !expiryValid || !enoughBalance} className="btn-primary w-full disabled:opacity-50">
            {submitting ? 'Confirming…' : 'Create market'}
          </button>
        )}
        {address && quote && !enoughBalance && (
          <div className="mt-3">
            <p className="text-xs text-error mb-2">Your balance ({balance} zkLTC) is below the deposit.</p>
            <FaucetButton />
          </div>
        )}
      </div>
    </div>
  );
}
