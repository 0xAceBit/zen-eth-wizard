import { Link } from 'react-router-dom';
import { BarChart3, Flame, Scale, Timer, TrendingUp } from 'lucide-react';
import { formatDistanceToNowStrict } from 'date-fns';
import { AnalyticsResponse, MoodResponse, useApi } from '../lib/api';
import MiniMarket from '../components/MiniMarket';
import ErrorBoundary from '../components/ErrorBoundary';

function Panel({ title, icon, children }: { title: string; icon: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="card p-5">
      <h3 className="font-semibold flex items-center gap-2 mb-2">{icon} {title}</h3>
      {children}
    </div>
  );
}

export default function Intelligence() {
  const { data, loading, error } = useApi<AnalyticsResponse>('/api/v1/analytics');
  const mood = useApi<MoodResponse>('/api/v1/sentiment/mood');

  return (
    <div className="pt-10">
      <h1 className="text-3xl font-bold mb-1">Market intelligence</h1>
      <p className="text-textSecondary mb-6">What is moving across Novyn's prediction markets right now. Informational only, not advice. <Link to="/scorecard" className="text-primary hover:underline">See how accurate it has been</Link>.</p>

      {error && <div className="card p-6 text-textSecondary">Analytics are unavailable right now. Try again shortly.</div>}
      {loading && <div className="card p-6 text-textSecondary">Loading…</div>}

      {data && (
        <ErrorBoundary label="Analytics">
          <div className="grid sm:grid-cols-3 gap-4 mb-6">
            <div className="card p-5"><div className="text-xs text-textSecondary font-mono uppercase">Markets</div><div className="text-2xl font-bold font-mono">{data.totals.markets}</div></div>
            <div className="card p-5"><div className="text-xs text-textSecondary font-mono uppercase">Open now</div><div className="text-2xl font-bold font-mono">{data.totals.open}</div></div>
            <div className="card p-5"><div className="text-xs text-textSecondary font-mono uppercase">Total staked</div><div className="text-2xl font-bold font-mono">{data.totals.totalStaked.toFixed(2)} <span className="text-primary text-base">zkLTC</span></div></div>
          </div>

          {mood.data && (
            <div className="card p-5 mb-6">
              <h3 className="font-semibold flex items-center gap-2 mb-3"><BarChart3 size={16} className="text-primary" /> Crypto market mood</h3>
              <div className="flex flex-wrap gap-3 text-sm font-mono">
                {mood.data.fearAndGreed && <span className="chip">Fear and Greed {mood.data.fearAndGreed.value} · {mood.data.fearAndGreed.label}</span>}
                {mood.data.assets.map((a) => (
                  <span key={a.asset} className="chip">{a.asset} ${a.last.toLocaleString(undefined, { maximumFractionDigits: 2 })} <span className={a.change24hPct >= 0 ? 'text-success' : 'text-error'}>{a.change24hPct >= 0 ? '+' : ''}{a.change24hPct.toFixed(1)}%</span></span>
                ))}
              </div>
            </div>
          )}

          <div className="grid md:grid-cols-2 gap-4">
            <Panel title="Trending by pool" icon={<Flame size={16} className="text-primary" />}>
              {data.trending.length ? data.trending.map((m) => <MiniMarket key={`${m.type}${m.id}`} m={m} />) : <p className="text-sm text-textSecondary">No open markets.</p>}
            </Panel>
            <Panel title="Most contested" icon={<Scale size={16} className="text-primary" />}>
              {data.mostContested.length ? data.mostContested.map((m) => <MiniMarket key={`${m.type}${m.id}`} m={m} />) : <p className="text-sm text-textSecondary">Not enough stakes yet.</p>}
            </Panel>
            <Panel title="Closing soon" icon={<Timer size={16} className="text-primary" />}>
              {data.closingSoon.length ? data.closingSoon.map((m) => <MiniMarket key={`${m.type}${m.id}`} m={m} extra={`closes in ${formatDistanceToNowStrict(new Date(m.closesAt))}`} />) : <p className="text-sm text-textSecondary">Nothing closing.</p>}
            </Panel>
            <Panel title="Biggest 24h moves" icon={<TrendingUp size={16} className="text-primary" />}>
              {data.movers.length ? data.movers.map((x) => <MiniMarket key={`${x.market.type}${x.market.id}`} m={x.market} extra={`${x.option} ${Math.round(x.from * 100)}% to ${Math.round(x.to * 100)}%`} />) : <p className="text-sm text-textSecondary">Moves appear once hourly snapshots have a day of history.</p>}
            </Panel>
          </div>

          <div className="card p-5 mt-4">
            <h3 className="font-semibold mb-3">By category</h3>
            <div className="flex flex-wrap gap-3 text-sm font-mono">
              {Object.entries(data.byCategory).map(([c, v]) => <span key={c} className="chip">{c}: {v.markets} markets · {v.totalPool.toFixed(2)} zkLTC</span>)}
            </div>
          </div>
        </ErrorBoundary>
      )}
    </div>
  );
}
