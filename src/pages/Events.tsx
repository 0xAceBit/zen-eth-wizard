import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Plus } from 'lucide-react';
import EventCard from '../components/EventCard';
import { CATEGORIES, EVENTS_DEPLOYED } from '../config/events';
import { categoryName, useEvents } from '../lib/events';

export default function Events() {
  const [filter, setFilter] = useState<string>('ALL');
  const { events, loading, error } = useEvents();
  const list = filter === 'ALL' ? events : events.filter((e) => categoryName(e.category) === filter);

  return (
    <div className="pt-10">
      <div className="flex items-end justify-between mb-6 flex-wrap gap-4">
        <div>
          <h1 className="text-3xl font-bold">Event Markets</h1>
          <p className="text-textSecondary">Politics, crypto, sports and more. Pick an outcome and stake <span className="text-primary">zkLTC</span> on it.</p>
        </div>
        <div className="flex gap-2 flex-wrap items-center">
          {['ALL', ...CATEGORIES].map((c) => (
            <button
              key={c}
              onClick={() => setFilter(c)}
              className={`px-4 py-2 rounded-lg text-sm transition-colors ${
                filter === c ? 'bg-primary text-white' : 'bg-surface text-textSecondary hover:text-white border border-border'
              }`}
            >
              {c === 'ALL' ? 'All' : c}
            </button>
          ))}
          <Link to="/create-event" className="btn-primary flex items-center gap-1 text-sm">
            <Plus size={16} /> Create event
          </Link>
        </div>
      </div>

      {!EVENTS_DEPLOYED && (
        <div className="card p-8 text-center text-textSecondary">
          Event markets are coming soon. They turn on once the event contract is live on LitVM.
        </div>
      )}
      {EVENTS_DEPLOYED && loading && <p className="text-textSecondary">Loading events from LitVM…</p>}
      {EVENTS_DEPLOYED && error && <p className="text-error text-sm">{error}</p>}
      {EVENTS_DEPLOYED && !loading && !error && list.length === 0 && (
        <div className="card p-8 text-center">
          <p className="text-textSecondary mb-4">No events here yet. Be the first to create one.</p>
          <Link to="/create-event" className="btn-primary inline-flex items-center gap-1"><Plus size={16} /> Create event</Link>
        </div>
      )}

      <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
        {list.map((e) => <EventCard key={e.id} e={e} />)}
      </div>
    </div>
  );
}
