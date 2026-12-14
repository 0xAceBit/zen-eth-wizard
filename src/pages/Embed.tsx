import { useEffect, useRef } from 'react';
import { useLocation } from 'react-router-dom';
import { MarketMini, MoodResponse, ScorecardResponse, useApi } from '../lib/api';
import { ScorecardBody } from './Scorecard';

type ApiMarket = MarketMini & { winningOption: number | null };

const COLORS = ['#00C076', '#8CA3AF', '#D9A441', '#E05252', '#5B8DEF', '#A78BFA'];
const origin = typeof window !== 'undefined' ? window.location.origin : '';

/** Tells the embedding page how tall the widget is so the iframe can resize. */
function useHeightReporter() {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const send = () => window.parent?.postMessage({ type: 'novyn:height', height: Math.ceil(el.getBoundingClientRect().height) + 2 }, '*');
    const ro = new ResizeObserver(send);
    ro.observe(el);
    send();
    return () => ro.disconnect();
  }, []);
  return ref;
}

function Frame({ children, href }: { children: React.ReactNode; href: string }) {
  const ref = useHeightReporter();
  return (
    <div ref={ref} className="p-3 text-white">
      <div className="card p-4">{children}</div>
      <a href={`${origin}${href}`} target="_blank" rel="noreferrer" className="block text-center text-[11px] text-textSecondary hover:text-white font-mono mt-2">Powered by Novyn · open on Novyn</a>
    </div>
  );
}

function MarketWidget({ type, id }: { type: string; id: string }) {
  const { data, error, loading } = useApi<ApiMarket>(`/api/v1/markets/${type}/${id}`);
  const href = type === 'price' ? `/markets/chain-${id}` : `/events/${id}`;
  if (loading) return <Frame href={href}><p className="text-sm text-textSecondary">Loading…</p></Frame>;
  if (error || !data) return <Frame href={href}><p className="text-sm text-textSecondary">This market is not available.</p></Frame>;
  return (
    <Frame href={href}>
      <div className="text-[11px] text-textSecondary font-mono mb-1">{data.category} · {data.status}</div>
      <div className="font-semibold leading-snug mb-3">{data.title}</div>
      <div className="space-y-2">
        {data.labels.map((l, i) => (
          <div key={l}>
            <div className="flex justify-between text-xs font-mono mb-1"><span>{l}{data.winningOption === i + 1 ? ' ✓' : ''}</span><span>{Math.round(data.impliedProbabilities[i] * 100)}%</span></div>
            <div className="h-2 rounded-full bg-borderSubtle overflow-hidden"><div style={{ width: `${data.impliedProbabilities[i] * 100}%`, background: COLORS[i % COLORS.length] }} className="h-full" /></div>
          </div>
        ))}
      </div>
      <div className="text-[11px] text-textSecondary font-mono mt-3">{data.totalPool.toFixed(2)} zkLTC staked</div>
    </Frame>
  );
}

function ScorecardWidget() {
  const { data, error } = useApi<ScorecardResponse>('/api/v1/scorecard');
  return <Frame href="/scorecard">{error || !data ? <p className="text-sm text-textSecondary">Scorecard unavailable.</p> : <ScorecardBody data={data} />}</Frame>;
}

function MoodWidget() {
  const { data, error } = useApi<MoodResponse>('/api/v1/sentiment/mood');
  return (
    <Frame href="/intelligence">
      <div className="font-semibold mb-2">Crypto market mood</div>
      {error || !data ? <p className="text-sm text-textSecondary">Unavailable.</p> : (
        <div className="flex flex-wrap gap-2 text-xs font-mono">
          {data.fearAndGreed && <span className="chip">Fear and Greed {data.fearAndGreed.value} · {data.fearAndGreed.label}</span>}
          {data.assets.map((a) => <span key={a.asset} className="chip">{a.asset} <span className={a.change24hPct >= 0 ? 'text-success' : 'text-error'}>{a.change24hPct >= 0 ? '+' : ''}{a.change24hPct.toFixed(1)}%</span></span>)}
        </div>
      )}
    </Frame>
  );
}

export default function Embed() {
  const parts = useLocation().pathname.split('/').filter(Boolean); // embed, kind, ...
  const [, kind, a, b] = parts;
  if (kind === 'market' && (a === 'price' || a === 'event') && /^\d+$/.test(b ?? '')) return <MarketWidget type={a} id={b} />;
  if (kind === 'scorecard') return <ScorecardWidget />;
  if (kind === 'mood') return <MoodWidget />;
  return <Frame href="/"><p className="text-sm text-textSecondary">Unknown widget.</p></Frame>;
}
