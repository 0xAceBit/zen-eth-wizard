import { Link } from 'react-router-dom';
import { MarketMini } from '../lib/api';

export default function MiniMarket({ m, extra }: { m: MarketMini; extra?: string }) {
  const top = Math.max(...m.impliedProbabilities);
  const lead = m.labels[m.impliedProbabilities.indexOf(top)];
  const href = m.type === 'price' ? `/markets/chain-${m.id}` : `/events/${m.id}`;
  return (
    <Link to={href} className="block py-3 border-b border-borderSubtle last:border-0 hover:text-primary">
      <div className="text-sm font-medium leading-snug">{m.title}</div>
      <div className="text-xs text-textSecondary font-mono mt-1">
        {m.totalPool.toFixed(2)} zkLTC · {lead} {Math.round(top * 100)}%{extra ? ` · ${extra}` : ''}
      </div>
    </Link>
  );
}
