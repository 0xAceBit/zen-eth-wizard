import { Contract } from 'ethers';
import { useEffect, useState } from 'react';
import { RESOLVER_CONSOLE_ADMINS } from '../config/access';
import { EVENTS_ADDRESS } from '../config/events';
import { MARKETS_ADDRESS } from '../config/contract';
import { getAuthorizedSigner } from './wallet';

export type ApiMarket = {
  type: 'price' | 'event';
  id: number;
  title: string;
  category: string;
  labels: string[];
  pools: number[];
  totalPool: number;
  closesAt: string;
  status: 'open' | 'locked' | 'closed' | 'settled' | 'void';
  winningOption: number | null;
  resolver: string;
  proposedOption: number | null;
  rules: string | null;
  url: string;
};

const ABI = [
  'function approveOutcome(uint256 id, uint8 expected)',
  'function resolveMarket(uint256 id, uint8 outcome)',
  'function resolveEvent(uint256 id, uint8 outcome)',
  'function lockEvent(uint256 id)',
];

export const voidOutcome = (type: 'price' | 'event') => (type === 'price' ? 3 : 255);

async function contractFor(type: 'price' | 'event'): Promise<Contract> {
  const signer = await getAuthorizedSigner();
  return new Contract(type === 'price' ? MARKETS_ADDRESS : EVENTS_ADDRESS, ABI, signer);
}

export async function approveProposal(m: ApiMarket, expected: number) {
  const c = await contractFor(m.type);
  return c.approveOutcome(m.id, expected);
}
export async function resolveDirect(m: ApiMarket, outcome: number) {
  const c = await contractFor(m.type);
  return m.type === 'price' ? c.resolveMarket(m.id, outcome) : c.resolveEvent(m.id, outcome);
}
export async function lockEvent(m: ApiMarket) {
  const c = await contractFor('event');
  return c.lockEvent(m.id);
}

/** Markets from the public API, plus whether the connected wallet may open the console. */
export function useResolverAccess(address: string | null, refreshKey = 0) {
  const [markets, setMarkets] = useState<ApiMarket[]>([]);
  const [loading, setLoading] = useState(Boolean(address));

  useEffect(() => {
    if (!address) { setMarkets([]); setLoading(false); return; }
    let cancelled = false;
    setLoading(true);
    fetch('/api/v1/markets?limit=100')
      .then((r) => (r.ok ? r.json() : { markets: [] }))
      .then((d: { markets?: ApiMarket[] }) => { if (!cancelled) setMarkets(d.markets ?? []); })
      .catch(() => { if (!cancelled) setMarkets([]); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [address, refreshKey]);

  const me = address?.toLowerCase() ?? '';
  const resolvers = new Set(markets.map((m) => m.resolver.toLowerCase()));
  const allowed = Boolean(me) && (RESOLVER_CONSOLE_ADMINS.includes(me) || resolvers.has(me));
  return { markets, loading, allowed };
}
