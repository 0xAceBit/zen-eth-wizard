import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, Plus, ShieldCheck, Ticket, X } from 'lucide-react';
import { formatEther } from 'ethers';
import { useWallet } from '../contexts/WalletContext';
import { showToast } from '../components/Toaster';
import FaucetButton from '../components/FaucetButton';
import { txUrl } from '../config/network';
import {
  CATEGORIES, EVENTS_DEPLOYED, MAX_EVENT_SECONDS, MAX_OPTIONS, MAX_OPTION_BYTES, MAX_QUESTION_BYTES,
  MAX_RULES_BYTES, MIN_EVENT_SECONDS, MIN_OPTIONS,
} from '../config/events';
import { readEventsContract, utf8Bytes, writeEventsContract } from '../lib/events';
import { friendlyError, getReadProvider } from '../lib/wallet';

type Quote = { required: bigint; holdsNft: boolean; feeBps: bigint };

const toLocalInput = (d: Date) => {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
};

export default function CreateEvent() {
  const { address, isOnLitVM, connect, switchToLitVM, balance, refreshBalance } = useWallet();
  const navigate = useNavigate();
  const [category, setCategory] = useState(0);
  const [question, setQuestion] = useState('');
  const [rules, setRules] = useState('');
  const [options, setOptions] = useState<string[]>(['', '']);
  const [closes, setCloses] = useState(() => toLocalInput(new Date(Date.now() + 30 * 24 * 3600 * 1000)));
  const [quote, setQuote] = useState<Quote | null>(null);
  const [quoteError, setQuoteError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!EVENTS_DEPLOYED || !address) { setQuote(null); return; }
    let cancelled = false;
    (async () => {
      try {
        const c = readEventsContract();
        const [q, feeBps] = await Promise.all([c.quoteCreation(address), c.creationFeeBps()]);
        if (!cancelled) { setQuote({ required: q.requiredValue, holdsNft: q.holdsNft, feeBps }); setQuoteError(null); }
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

  const cleanOptions = options.map((o) => o.trim());
  const closesMs = new Date(closes).getTime();
  const secondsAhead = (closesMs - Date.now()) / 1000;
  const problems: string[] = [];
  if (!question.trim()) problems.push('Add a question.');
  else if (utf8Bytes(question.trim()) > MAX_QUESTION_BYTES) problems.push(`Question is over ${MAX_QUESTION_BYTES} characters.`);
  if (!rules.trim()) problems.push('Add the resolution rules (how and where the result is decided).');
  else if (utf8Bytes(rules.trim()) > MAX_RULES_BYTES) problems.push(`Rules are over ${MAX_RULES_BYTES} characters.`);
  if (cleanOptions.some((o) => !o)) problems.push('Fill in every option or remove the empty ones.');
  if (cleanOptions.some((o) => utf8Bytes(o) > MAX_OPTION_BYTES)) problems.push(`Each option must be ${MAX_OPTION_BYTES} characters or fewer.`);
  if (new Set(cleanOptions.map((o) => o.toLowerCase())).size !== cleanOptions.length) problems.push('Every option must be different.');
  if (!(secondsAhead > MIN_EVENT_SECONDS + 60 && secondsAhead < MAX_EVENT_SECONDS - 60)) problems.push('Closing date must be between 1 hour and 2 years from now.');
  const enoughBalance = !quote || quote.holdsNft || parseFloat(balance) >= parseFloat(formatEther(quote.required));

  const setOption = (i: number, v: string) => setOptions((prev) => prev.map((o, j) => (j === i ? v : o)));

  const submit = async () => {
    if (!address) { await connect(); return; }
    if (!isOnLitVM) { await switchToLitVM(); return; }
    if (!quote) return;
    if (problems.length) { showToast(problems[0], 'error'); return; }
    setSubmitting(true);
    try {
      if (!quote.holdsNft) {
        const bal = await getReadProvider().getBalance(address);
        if (bal < quote.required) { showToast('Not enough zkLTC for the creation deposit. Use the faucet to get more.', 'error'); return; }
      }
      const c = await writeEventsContract();
      const tx = await c.createEvent(question.trim(), rules.trim(), cleanOptions, category, BigInt(Math.floor(closesMs / 1000)), {
        value: quote.holdsNft ? 0n : quote.required,
      });
      showToast('Event submitted', 'success', txUrl(tx.hash));
      const receipt = await tx.wait();
      let newId: string | null = null;
      for (const log of receipt?.logs ?? []) {
        try {
          const parsed = c.interface.parseLog(log);
          if (parsed?.name === 'EventCreated') newId = parsed.args.id.toString();
        } catch { /* not our event */ }
      }
      showToast('Event market created on LitVM', 'success', txUrl(tx.hash));
      void refreshBalance();
      navigate(newId ? `/events/${newId}` : '/events');
    } catch (e: any) {
      showToast(friendlyError(e), 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const back = (
    <Link to="/events" className="text-sm text-textSecondary hover:text-white flex items-center gap-1 mb-4"><ArrowLeft size={14} /> All events</Link>
  );

  if (!EVENTS_DEPLOYED) {
    return (
      <div className="pt-10 max-w-xl">
        {back}
        <div className="card p-6">
          <h1 className="text-2xl font-bold mb-2">Create an event market</h1>
          <p className="text-textSecondary text-sm">Event markets turn on once the event contract is deployed to LitVM and its address is set as <span className="font-mono text-primary">VITE_EVENTS_ADDRESS</span>.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="pt-10 max-w-xl">
      {back}
      <div className="card p-6">
        <h1 className="text-2xl font-bold mb-1">Create an event market</h1>
        <p className="text-sm text-textSecondary mb-6">Ask anything with a clear answer: politics, crypto, sports, entertainment. People stake on the option they think will happen.</p>

        <label className="text-xs text-textSecondary uppercase tracking-wide font-mono">Category</label>
        <div className="flex flex-wrap gap-2 mt-1 mb-4">
          {CATEGORIES.map((c, i) => (
            <button key={c} onClick={() => setCategory(i)} className={`px-3 py-1.5 rounded-lg text-sm transition-colors ${category === i ? 'bg-primary text-white' : 'bg-surface text-textSecondary border border-border hover:text-white'}`}>{c}</button>
          ))}
        </div>

        <label className="text-xs text-textSecondary uppercase tracking-wide font-mono">Question</label>
        <textarea value={question} onChange={(e) => setQuestion(e.target.value)} rows={2} maxLength={MAX_QUESTION_BYTES} placeholder="When will LitVM launch its token (TGE)?" className="field mt-1 mb-1 w-full" />
        <p className="text-[11px] text-textSecondary mb-4">{utf8Bytes(question)}/{MAX_QUESTION_BYTES}</p>

        <label className="text-xs text-textSecondary uppercase tracking-wide font-mono">Options ({MIN_OPTIONS} to {MAX_OPTIONS})</label>
        <div className="space-y-2 mt-1 mb-2">
          {options.map((o, i) => (
            <div key={i} className="flex gap-2">
              <input value={o} maxLength={MAX_OPTION_BYTES} onChange={(e) => setOption(i, e.target.value)} placeholder={`Option ${i + 1}`} className="field flex-1" />
              {options.length > MIN_OPTIONS && (
                <button onClick={() => setOptions((prev) => prev.filter((_, j) => j !== i))} className="btn-ghost p-2" title="Remove option"><X size={16} /></button>
              )}
            </div>
          ))}
        </div>
        {options.length < MAX_OPTIONS && (
          <button onClick={() => setOptions((prev) => [...prev, ''])} className="text-sm text-primary hover:underline flex items-center gap-1 mb-4"><Plus size={14} /> Add option</button>
        )}

        <label className="text-xs text-textSecondary uppercase tracking-wide font-mono block mt-2">Resolution rules</label>
        <textarea value={rules} onChange={(e) => setRules(e.target.value)} rows={3} maxLength={MAX_RULES_BYTES} placeholder="Resolves by the date of the official token launch announced by LitVM. Source: litvm.com and official LitVM X account." className="field mt-1 mb-1 w-full" />
        <p className="text-[11px] text-textSecondary mb-4">{utf8Bytes(rules)}/{MAX_RULES_BYTES}. Say exactly how and where the result is decided.</p>

        <label className="text-xs text-textSecondary uppercase tracking-wide font-mono">Staking closes</label>
        <input type="datetime-local" value={closes} onChange={(e) => setCloses(e.target.value)} className="field mt-1 mb-1" />
        <p className="text-[11px] text-textSecondary mb-5">Staking stops at this date, or sooner if the resolver closes it once the event has happened.</p>

        <div className="rounded-lg border border-border bg-surface p-4 mb-5 text-sm">
          {!address && <p className="text-textSecondary">Connect your wallet to see what creating an event costs you.</p>}
          {address && quoteError && <p className="text-error">{quoteError}</p>}
          {address && !quoteError && !quote && <p className="text-textSecondary">Checking your access…</p>}
          {quote?.holdsNft && (
            <p className="flex items-start gap-2 text-success"><Ticket size={16} className="mt-0.5 shrink-0" /> Your wallet has free market creation. No deposit or fee, you only pay network gas.</p>
          )}
          {quote && !quote.holdsNft && split && (
            <div>
              <p className="flex items-start gap-2 mb-2"><ShieldCheck size={16} className="mt-0.5 shrink-0 text-primary" /> Creating an event needs a deposit of <span className="font-mono">{formatEther(quote.required)} zkLTC</span>.</p>
              <div className="text-xs font-mono text-textSecondary space-y-1">
                <div className="flex justify-between"><span>Creation fee</span><span>{formatEther(split.fee)} zkLTC</span></div>
                <div className="flex justify-between"><span>Refundable bond</span><span>{formatEther(split.bond)} zkLTC</span></div>
              </div>
              <p className="text-[11px] text-textSecondary mt-2">You can reclaim the bond after the event closes or is settled.</p>
            </div>
          )}
        </div>

        {problems.length > 0 && (question || rules || cleanOptions.some(Boolean)) && (
          <ul className="text-xs text-warning mb-4 list-disc pl-4 space-y-0.5">{problems.map((p) => <li key={p}>{p}</li>)}</ul>
        )}

        {!address ? (
          <button onClick={connect} className="btn-primary w-full">Connect Wallet</button>
        ) : !isOnLitVM ? (
          <button onClick={switchToLitVM} className="btn-danger w-full">Switch to LitVM</button>
        ) : (
          <button onClick={submit} disabled={submitting || !quote || problems.length > 0 || !enoughBalance} className="btn-primary w-full disabled:opacity-50">
            {submitting ? 'Confirming…' : 'Create event'}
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
