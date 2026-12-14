import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Activity } from 'lucide-react';
import { HistoryResponse, useApi } from '../lib/api';

const COLORS = ['#00C076', '#8CA3AF', '#D9A441', '#E05252', '#5B8DEF', '#A78BFA'];
const timeLabel = (t: number) => new Date(t).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });

/** Implied probability over time plus recent stake activity. Hides itself if the history service is unavailable. */
export default function PoolCharts({ type, id }: { type: 'price' | 'event'; id: number }) {
  const { data, loading, error } = useApi<HistoryResponse>(`/api/v1/history/${type}/${id}`);

  if (error) return null; // the history API is optional: the rest of the page already works without it
  if (loading || !data) {
    return <div className="card p-6 mt-4 text-sm text-textSecondary">Loading pool history…</div>;
  }

  const rows = data.points.map((p) => {
    const row: Record<string, number> = { t: p.t };
    data.labels.forEach((l, i) => { row[l] = Math.round(p.probabilities[i] * 1000) / 10; });
    return row;
  });
  const noActivity = data.stakeCount === 0 && data.points.length <= 1;
  const net24 = data.last24h.reduce((a, b) => a + b, 0);

  return (
    <div className="card p-6 mt-4">
      <div className="flex items-center justify-between mb-4 gap-2 flex-wrap">
        <h3 className="font-semibold flex items-center gap-2"><Activity size={16} className="text-primary" /> Implied chance over time</h3>
        <span className="text-xs font-mono text-textSecondary">
          {data.stakeCount} stakes · {data.uniqueStakers} wallets · {net24.toFixed(2)} zkLTC in 24h
        </span>
      </div>

      {noActivity ? (
        <p className="text-sm text-textSecondary">No stakes recorded yet. The chart fills in as people stake.</p>
      ) : (
        <div className="h-56 -mx-2">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={rows} stackOffset="expand">
              <CartesianGrid stroke="#1A232C" vertical={false} />
              <XAxis dataKey="t" type="number" domain={['dataMin', 'dataMax']} tickFormatter={(t) => new Date(t).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })} stroke="#8CA3AF" fontSize={11} />
              <YAxis tickFormatter={(v) => `${Math.round(v * 100)}%`} stroke="#8CA3AF" fontSize={11} width={40} />
              <Tooltip
                contentStyle={{ background: '#171717', border: '1px solid #2F2F2F', borderRadius: 8 }}
                labelFormatter={(t) => timeLabel(Number(t))}
                formatter={(v: number, name: string) => [`${v.toFixed(1)}%`, name]}
              />
              {data.labels.map((l, i) => (
                <Area key={l} type="stepAfter" dataKey={l} stackId="1" stroke={COLORS[i % COLORS.length]} fill={COLORS[i % COLORS.length]} fillOpacity={0.35} />
              ))}
            </AreaChart>
          </ResponsiveContainer>
        </div>
      )}

      <p className="text-[11px] text-textSecondary mt-3">
        {data.coverage.complete
          ? 'Full history since the contract launched.'
          : 'Showing recent activity only; earlier stakes are folded into the opening balance.'} Times are approximate.
      </p>
    </div>
  );
}
