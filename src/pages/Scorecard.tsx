import { Target } from 'lucide-react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { ScorecardResponse, useApi } from '../lib/api';

const pct = (v: number | null) => (v === null ? 'n/a' : `${Math.round(v * 100)}%`);

function Stat({ label, value, sub }: { label: string; value: string; sub: string }) {
  return (
    <div className="card p-5">
      <div className="text-xs text-textSecondary font-mono uppercase">{label}</div>
      <div className="text-2xl font-bold font-mono">{value}</div>
      <div className="text-xs text-textSecondary mt-1">{sub}</div>
    </div>
  );
}

export function ScorecardBody({ data }: { data: ScorecardResponse }) {
  const bins = data.calibration.filter((b) => b.count > 0).map((b) => ({
    name: `${Math.round(b.range[0] * 100)}-${Math.round(b.range[1] * 100)}%`,
    predicted: Math.round((b.predicted ?? 0) * 100),
    actual: Math.round((b.actual ?? 0) * 100),
    count: b.count,
  }));

  return (
    <>
      {!data.ready && (
        <div className="card p-5 mb-4 border-warning/30 text-sm">
          Not enough data yet. {data.settledMarkets} of {data.minSample} markets have settled with a saved forecast. Numbers below are shown for transparency but are too few to mean much.
        </div>
      )}
      <div className="grid sm:grid-cols-3 gap-4 mb-4">
        <Stat label="Crowd: top pick right" value={pct(data.crowd.hitRate)} sub={`${data.settledMarkets} settled markets`} />
        <Stat label="Sentiment Index: calls right" value={pct(data.sentiment.hitRate)} sub={`${data.sentiment.calls} directional calls (price markets)`} />
        <Stat label="AI notes: lean right" value={pct(data.ai.hitRate)} sub={`${data.ai.calls} markets with a lean`} />
      </div>
      <div className="grid sm:grid-cols-2 gap-4 mb-4">
        <Stat label="Crowd Brier score" value={data.crowd.meanBrier === null ? 'n/a' : data.crowd.meanBrier.toFixed(3)} sub={`Lower is better. Coin-flip baseline ${data.crowd.baselineBrier === null ? 'n/a' : data.crowd.baselineBrier.toFixed(3)}`} />
        <Stat label="AI Brier score" value={data.ai.meanBrier === null ? 'n/a' : data.ai.meanBrier.toFixed(3)} sub="Lower is better. 0.25 is a coin flip" />
      </div>
      <div className="card p-6 mb-4">
        <h3 className="font-semibold mb-1">Calibration</h3>
        <p className="text-xs text-textSecondary mb-4">When the crowd's top pick was priced at a given chance, how often did it win? Bars close together mean the odds were honest.</p>
        {bins.length === 0 ? <p className="text-sm text-textSecondary">No settled markets yet.</p> : (
          <div className="h-56 -mx-2">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={bins}>
                <CartesianGrid stroke="#1A232C" vertical={false} />
                <XAxis dataKey="name" stroke="#8CA3AF" fontSize={11} />
                <YAxis stroke="#8CA3AF" fontSize={11} unit="%" domain={[0, 100]} />
                <Tooltip contentStyle={{ background: '#171717', border: '1px solid #2F2F2F', borderRadius: 8 }} />
                <Bar dataKey="predicted" name="Priced at" fill="#8CA3AF" />
                <Bar dataKey="actual" name="Actually won" fill="#00C076" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>
      <p className="text-[11px] text-textSecondary">{data.note}</p>
    </>
  );
}

export default function Scorecard() {
  const { data, loading, error } = useApi<ScorecardResponse>('/api/v1/scorecard');
  return (
    <div className="pt-10 max-w-3xl mx-auto">
      <h1 className="text-3xl font-bold mb-1 flex items-center gap-2"><Target className="text-primary" /> Scorecard</h1>
      <p className="text-textSecondary mb-6">How accurate the crowd, the Sentiment Index and the AI notes were against settled outcomes. Forecasts are saved while a market is open, so they can't be adjusted afterwards.</p>
      {error && <div className="card p-6 text-textSecondary">The scorecard is unavailable right now.</div>}
      {loading && <div className="card p-6 text-textSecondary">Loading…</div>}
      {data && <ScorecardBody data={data} />}
    </div>
  );
}
