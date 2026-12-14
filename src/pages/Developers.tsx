import { useState } from 'react';
import { Code2, Play } from 'lucide-react';

const BASE = typeof window !== 'undefined' ? window.location.origin : '';

const ENDPOINTS = [
  { path: '/api/v1/markets?status=open&limit=5', title: 'List markets', desc: 'Filter by type (price or event), status, category. Largest pool first.' },
  { path: '/api/v1/markets/event/1', title: 'One market', desc: 'Full detail: options, pools, implied probabilities, status and rules.' },
  { path: '/api/v1/history/event/1', title: 'Pool history', desc: 'Cumulative pools and implied chance over time, rebuilt from onchain stakes.' },
  { path: '/api/v1/sentiment/event/1', title: 'Sentiment Index', desc: 'The 0 to 100 score with every component, weight and detail.' },
  { path: '/api/v1/insight/event/1', title: 'AI market note', desc: 'The stored AI note for a market. Public requests never trigger new AI calls.' },
  { path: '/api/v1/scorecard', title: 'Scorecard', desc: 'How accurate the crowd, the Sentiment Index and AI notes were against settled outcomes.' },
  { path: '/api/v1/analytics', title: 'Cross-market analytics', desc: 'Trending, most contested, closing soon and biggest 24h moves across Novyn markets.' },
  { path: '/api/v1/sentiment/mood', title: 'Market mood', desc: 'Fear and Greed plus 24h moves for BTC, ETH, SOL and LTC.' },
  { path: '/api/v1/openapi.json', title: 'OpenAPI document', desc: 'Machine-readable description of every endpoint.' },
];

function Endpoint({ path, title, desc }: (typeof ENDPOINTS)[number]) {
  const [out, setOut] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const run = async () => {
    setBusy(true);
    try {
      const r = await fetch(path);
      const text = await r.text();
      try { setOut(JSON.stringify(JSON.parse(text), null, 2).slice(0, 2500)); } catch { setOut(`HTTP ${r.status}\n${text.slice(0, 500)}`); }
    } catch (e: any) {
      setOut(`Request failed: ${e?.message ?? 'unknown error'}`);
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="card p-5">
      <div className="flex items-start justify-between gap-3 flex-wrap">
        <div className="min-w-0">
          <h3 className="font-semibold">{title}</h3>
          <p className="text-sm text-textSecondary">{desc}</p>
        </div>
        <button onClick={run} disabled={busy} className="btn-ghost flex items-center gap-1 text-sm"><Play size={14} /> {busy ? 'Running…' : 'Try it'}</button>
      </div>
      <code className="block mt-3 text-xs font-mono bg-surface border border-border rounded p-2 overflow-x-auto whitespace-nowrap">GET {BASE}{path}</code>
      {out && <pre className="mt-3 text-[11px] font-mono bg-surface border border-border rounded p-3 max-h-72 overflow-auto">{out}</pre>}
    </div>
  );
}

function WidgetBuilder() {
  const [kind, setKind] = useState<'market' | 'scorecard' | 'mood'>('market');
  const [type, setType] = useState<'event' | 'price'>('event');
  const [id, setId] = useState('1');
  const path = kind === 'market' ? `/embed/market/${type}/${id.replace(/\D/g, '') || '1'}` : `/embed/${kind}`;
  const attrs = kind === 'market' ? ` data-type="${type}" data-id="${id.replace(/\D/g, '') || '1'}"` : '';
  const snippet = `<div data-novyn="${kind}"${attrs}></div>\n<script async src="${BASE}/embed.js"></script>`;
  return (
    <div className="card p-5 mt-8">
      <h2 className="font-semibold mb-1">Embeddable widgets</h2>
      <p className="text-sm text-textSecondary mb-4">Drop a live market, the scorecard or the market mood on any site. Widgets resize themselves and link back to Novyn.</p>
      <div className="flex flex-wrap gap-2 mb-3 text-sm">
        <select value={kind} onChange={(e) => setKind(e.target.value as typeof kind)} className="field !w-auto !py-2"><option value="market">Market</option><option value="scorecard">Scorecard</option><option value="mood">Market mood</option></select>
        {kind === 'market' && <>
          <select value={type} onChange={(e) => setType(e.target.value as typeof type)} className="field !w-auto !py-2"><option value="event">Event</option><option value="price">Price</option></select>
          <input value={id} onChange={(e) => setId(e.target.value)} className="field !w-24 !py-2" inputMode="numeric" aria-label="Market id" />
        </>}
      </div>
      <pre className="text-[11px] font-mono bg-surface border border-border rounded p-3 overflow-x-auto mb-3 whitespace-pre-wrap break-all">{snippet}</pre>
      <iframe key={path} title="Widget preview" src={path} className="w-full max-w-md h-64 border-0 rounded" />
    </div>
  );
}

export default function Developers() {
  return (
    <div className="pt-10 max-w-3xl mx-auto">
      <h1 className="text-3xl font-bold mb-2 flex items-center gap-2"><Code2 className="text-primary" /> Novyn API</h1>
      <p className="text-textSecondary mb-6">
        Free, read-only data about prediction markets on LitVM LiteForge Testnet. No key needed. JSON over HTTPS with open CORS, cached for 30 to 120 seconds and limited to 120 requests per minute per IP. Data is informational and not financial advice.
      </p>
      <div className="space-y-4">{ENDPOINTS.map((e) => <Endpoint key={e.path} {...e} />)}</div>
      <WidgetBuilder />
      <p className="text-xs text-textSecondary mt-6">
        Onchain values are zkLTC on a test network. History timestamps are approximate. Please attribute "Data from Novyn" when you use it.
      </p>
    </div>
  );
}
