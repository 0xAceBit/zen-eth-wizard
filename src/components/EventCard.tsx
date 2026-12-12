import { Link } from 'react-router-dom';
import { Clock, Layers } from 'lucide-react';
import { formatDistanceToNowStrict } from 'date-fns';
import { categoryName, eventStatus, statusLabel } from '../lib/events';
import type { EventMarket } from '../lib/events';

const BAR_COLORS = ['bg-success', 'bg-primary', 'bg-warning', 'bg-error', 'bg-secondary', 'bg-borderSubtle'];

export default function EventCard({ e }: { e: EventMarket }) {
  const status = eventStatus(e);
  const open = status === 'open';
  const lead = e.pools.reduce((best, p, i) => (p > e.pools[best] ? i : best), 0);

  return (
    <Link to={`/events/${e.id}`} className="card p-card block hover:border-primary transition-colors group">
      <div className="flex items-center justify-between mb-3">
        <span className="chip font-mono">{categoryName(e.category)}</span>
        <span className="flex items-center gap-1 text-xs text-textSecondary">
          <Clock size={12} />
          {open ? `${formatDistanceToNowStrict(e.closesAt)} left` : statusLabel(e).split(',')[0]}
        </span>
      </div>
      <h3 className="font-semibold leading-snug mb-3 group-hover:text-primary transition-colors line-clamp-3">{e.question}</h3>

      <div className="flex gap-1 h-2 rounded-full overflow-hidden mb-3 bg-borderSubtle">
        {e.totalPool > 0
          ? e.pools.map((p, i) => <div key={i} className={BAR_COLORS[i % BAR_COLORS.length]} style={{ width: `${(p / e.totalPool) * 100}%` }} />)
          : null}
      </div>

      <div className="text-xs font-mono text-textSecondary">
        {e.totalPool > 0 ? (
          <span>
            Leading: <span className="text-white">{e.options[lead]}</span> · {((e.pools[lead] / e.totalPool) * 100).toFixed(0)}%
          </span>
        ) : (
          <span>No stakes yet</span>
        )}
      </div>
      <div className="mt-3 pt-3 border-t border-border flex items-center gap-1 text-xs text-textSecondary">
        <Layers size={12} /> {e.optionCount} options · pool {e.totalPool.toFixed(2)} zkLTC
      </div>
    </Link>
  );
}
