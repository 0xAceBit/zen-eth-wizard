import { Info } from 'lucide-react';
import { oddsTable, probabilitiesAfterStake, scenarios } from '../lib/odds';

const BAR_COLORS = ['bg-success', 'bg-primary', 'bg-warning', 'bg-error', 'bg-secondary', 'bg-borderSubtle'];

type Props = {
  labels: string[];
  pools: number[];
  /** Option the user is looking at or about to stake on. */
  selected: number;
  /** Amount currently typed in the stake box, in zkLTC. */
  stake: number;
  /** When false the simulator is hidden (market closed). */
  open: boolean;
};

const fmt = (n: number) => (Math.abs(n) >= 100 ? n.toFixed(1) : n.toFixed(4));
const pct = (n: number) => `${(n * 100).toFixed(1)}%`;

/** Live implied odds, pool depth and a payout simulator. Pools are pari-mutuel: winners split the whole pool. */
export default function OddsPanel({ labels, pools, selected, stake, open }: Props) {
  const rows = oddsTable(pools);
  const total = pools.reduce((a, b) => a + b, 0);
  const after = probabilitiesAfterStake(pools, selected, stake);
  const sims = open ? scenarios(labels, pools, selected, stake) : [];

  return (
    <div className="card p-6 mt-4">
      <div className="flex items-center justify-between mb-4">
        <h3 className="font-semibold">Live odds and pool depth</h3>
        <span className="text-xs font-mono text-textSecondary">Pool {total.toFixed(2)} zkLTC</span>
      </div>

      <div className="flex gap-1 h-3 rounded-full overflow-hidden bg-borderSubtle mb-4" aria-label="Pool depth">
        {total > 0 && rows.map((r) => (
          <div key={r.index} className={BAR_COLORS[r.index % BAR_COLORS.length]} style={{ width: `${r.probability * 100}%` }} />
        ))}
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-xs text-textSecondary font-mono">
              <th className="pb-2 font-normal">Option</th>
              <th className="pb-2 font-normal text-right">Implied chance</th>
              <th className="pb-2 font-normal text-right">Pool</th>
              <th className="pb-2 font-normal text-right">Pays per 1 zkLTC</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.index} className={`border-t border-borderSubtle ${r.index === selected && open ? 'bg-surfaceElevated' : ''}`}>
                <td className="py-2 pr-2">
                  <span className="inline-flex items-center gap-2 break-words">
                    <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${BAR_COLORS[r.index % BAR_COLORS.length]}`} />
                    {labels[r.index]}
                  </span>
                </td>
                <td className="py-2 text-right font-mono">{pct(r.probability)}</td>
                <td className="py-2 text-right font-mono">{r.pool.toFixed(2)}</td>
                <td className="py-2 text-right font-mono">{`${r.multiple.toFixed(2)}x`}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {open && stake > 0 && (
        <div className="mt-5 rounded-lg border border-border bg-surface p-4">
          <h4 className="text-sm font-semibold mb-1">Payout simulator</h4>
          <p className="text-xs text-textSecondary mb-3">
            If you stake <span className="font-mono text-white">{stake}</span> zkLTC on <span className="text-white">{labels[selected]}</span>
            , your stake moves its chance from {pct(rows[selected]?.probability ?? 0)} to {pct(after[selected] ?? 0)}.
          </p>
          <div className="space-y-2">
            {sims.map((s) => (
              <div key={s.label} className="flex justify-between text-sm">
                <span className="text-textSecondary">{s.label}</span>
                <span className={`font-mono ${s.kind === 'win' ? 'text-success' : s.kind === 'lose' ? 'text-error' : 'text-textSecondary'}`}>
                  {s.kind === 'lose' ? `lose ${fmt(stake)}` : `${fmt(s.payout)} zkLTC`}
                  {s.kind === 'win' && <span className="text-textSecondary"> ({s.profit >= 0 ? '+' : ''}{fmt(s.profit)})</span>}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      <p className="flex items-start gap-2 text-[11px] text-textSecondary mt-4">
        <Info size={13} className="shrink-0 mt-0.5" />
        Pools are pari-mutuel, not an order book or AMM. Odds move as stakes arrive, and the final payout is set when staking closes. There is no fee on stakes.
      </p>
    </div>
  );
}
