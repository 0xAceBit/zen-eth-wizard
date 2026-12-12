import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Plus } from 'lucide-react';
import { MARKETS, Asset } from '../data/markets';
import MarketCard from '../components/MarketCard';
import { MARKETS_DEPLOYED } from '../config/contract';
import { useOnchainMarkets } from '../lib/markets';

const ASSETS: (Asset | 'ALL')[] = ['ALL', 'BTC', 'ETH', 'SOL', 'LTC'];

export default function Markets() {
  const [filter, setFilter] = useState<Asset | 'ALL'>('ALL');
  const { markets: onchain, loading, error } = useOnchainMarkets();

  // Once the contract is live, only real onchain markets are listed. Demo markets stay as a preview before that.
  const source = MARKETS_DEPLOYED ? onchain : MARKETS;
  const list = filter === 'ALL' ? source : source.filter((m) => m.asset === filter);

  return (
    <div className="pt-10">
      <div className="flex items-end justify-between mb-6 flex-wrap gap-4">
        <div>
          <h1 className="text-3xl font-bold">Prediction Markets</h1>
          <p className="text-textSecondary">All stakes denominated in native <span className="text-primary">zkLTC</span> on LitVM</p>
        </div>
        <div className="flex gap-2 flex-wrap items-center">
          {ASSETS.map((a) => (
            <button
              key={a}
              onClick={() => setFilter(a)}
              className={`px-4 py-2 rounded-lg text-sm font-mono transition-colors ${
                filter === a ? 'bg-primary text-white' : 'bg-surface text-textSecondary hover:text-white border border-border'
              }`}
            >
              {a}
            </button>
          ))}
          <Link to="/events" className="btn-ghost flex items-center gap-1 text-sm">Event markets</Link>
          <Link to="/create" className="btn-primary flex items-center gap-1 text-sm">
            <Plus size={16} /> Create market
          </Link>
        </div>
      </div>

      {MARKETS_DEPLOYED && loading && <p className="text-textSecondary">Loading markets from LitVM…</p>}
      {MARKETS_DEPLOYED && error && <p className="text-error text-sm">{error}</p>}
      {MARKETS_DEPLOYED && !loading && !error && list.length === 0 && (
        <div className="card p-8 text-center">
          <p className="text-textSecondary mb-4">No markets yet. Be the first to create one.</p>
          <Link to="/create" className="btn-primary inline-flex items-center gap-1"><Plus size={16} /> Create market</Link>
        </div>
      )}

      <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
        {list.map((m) => <MarketCard key={m.id} m={m} />)}
      </div>
    </div>
  );
}
