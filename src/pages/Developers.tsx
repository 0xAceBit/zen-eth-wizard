import { useState } from 'react';
import { Code2, Play } from 'lucide-react';

const BASE = typeof window !== 'undefined' ? window.location.origin : '';

const ENDPOINTS = [
  { path: '/api/v1/markets?status=open&limit=5', title: 'List markets', desc: 'Filter by type (price or event), status, category. Largest pool first.' },
  { path: '/api/v1/markets/event/1', title: 'One market', desc: 'Full detail: options, pools, implied probabilities, status and rules.' },
  { path: '/api/v1/history/event/1', title: 'Pool history', desc: 'Cumulative pools and implied chance over time, rebuilt from onchain stakes.' },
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

export default function Developers() {
  return (
    <div className="pt-10 max-w-3xl mx-auto">
      <h1 className="text-3xl font-bold mb-2 flex items-center gap-2"><Code2 className="text-primary" /> Novyn API</h1>
      <p className="text-textSecondary mb-6">
        Free, read-only data about prediction markets on LitVM LiteForge Testnet. No key needed. JSON over HTTPS with open CORS, cached for 30 to 120 seconds and limited to 120 requests per minute per IP. Data is informational and not financial advice.
      </p>
      <div className="space-y-4">{ENDPOINTS.map((e) => <Endpoint key={e.path} {...e} />)}</div>
      <p className="text-xs text-textSecondary mt-6">
        Onchain values are zkLTC on a test network. History timestamps are approximate. Please attribute "Data from Novyn" when you use it.
      </p>
    </div>
  );
}
