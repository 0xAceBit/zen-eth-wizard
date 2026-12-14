import { Link } from 'react-router-dom';
import { MoodResponse, useApi } from '../lib/api';

/** Small live strip of crypto market mood. Renders nothing if the data service is unavailable. */
export default function MoodStrip() {
  const { data, error } = useApi<MoodResponse>('/api/v1/sentiment/mood');
  if (error || !data) return null;
  return (
    <Link to="/intelligence" className="mt-6 flex flex-wrap items-center gap-2 text-xs font-mono text-textSecondary hover:text-white">
      <span className="text-primary">Market mood</span>
      {data.fearAndGreed && <span className="chip">Fear and Greed {data.fearAndGreed.value}</span>}
      {data.assets.map((a) => (
        <span key={a.asset} className="chip">{a.asset} <span className={a.change24hPct >= 0 ? 'text-success' : 'text-error'}>{a.change24hPct >= 0 ? '+' : ''}{a.change24hPct.toFixed(1)}%</span></span>
      ))}
    </Link>
  );
}
