import { Contract, formatEther } from 'ethers';
import { useCallback, useEffect, useState } from 'react';
import { CATEGORIES, EVENTS_ABI, EVENTS_ADDRESS, EVENTS_DEPLOYED, VOID_OUTCOME } from '../config/events';
import { getAuthorizedSigner, getReadProvider } from './wallet';

export type EventMarket = {
  id: number;
  creator: string;
  category: number;
  closesAt: number; // ms epoch
  optionCount: number;
  settled: boolean;
  locked: boolean;
  outcome: number; // 0 none, 1..n winning option, 255 void
  resolver: string;
  bond: string; // zkLTC
  bondClaimed: boolean;
  totalPool: number; // zkLTC
  question: string;
  rules: string;
  options: string[];
  pools: number[]; // zkLTC per option
};

export function readEventsContract(): Contract {
  return new Contract(EVENTS_ADDRESS, EVENTS_ABI, getReadProvider());
}

export async function writeEventsContract(): Promise<Contract> {
  const signer = await getAuthorizedSigner();
  return new Contract(EVENTS_ADDRESS, EVENTS_ABI, signer);
}

export const categoryName = (c: number) => CATEGORIES[c] ?? 'Other';

function mapEvent(id: number, r: any): EventMarket {
  return {
    id,
    creator: r.creator,
    category: Number(r.category),
    closesAt: Number(r.closesAt) * 1000,
    optionCount: Number(r.optionCount),
    settled: r.settled,
    locked: r.locked,
    outcome: Number(r.outcome),
    resolver: r.resolver,
    bond: formatEther(r.bond),
    bondClaimed: r.bondClaimed,
    totalPool: parseFloat(formatEther(r.totalPool)),
    question: r.question,
    rules: r.rules,
    options: [...r.options] as string[],
    pools: [...r.pools].map((p: bigint) => parseFloat(formatEther(p))),
  };
}

export async function fetchEvents(): Promise<EventMarket[]> {
  if (!EVENTS_DEPLOYED) return [];
  const c = readEventsContract();
  const count = Number(await c.eventCount());
  const ids = Array.from({ length: count }, (_, i) => i + 1).reverse().slice(0, 60);
  const rows = await Promise.all(ids.map((id) => c.getFunction('getEvent')(id).then((r: any) => mapEvent(id, r)).catch(() => null)));
  return rows.filter((e: EventMarket | null): e is EventMarket => e !== null);
}

export function useEvents() {
  const [events, setEvents] = useState<EventMarket[]>([]);
  const [loading, setLoading] = useState(EVENTS_DEPLOYED);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    if (!EVENTS_DEPLOYED) return;
    setLoading(true);
    try {
      setEvents(await fetchEvents());
      setError(null);
    } catch (e: any) {
      setError(e?.shortMessage || e?.message || 'Could not load events');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void reload(); }, [reload]);
  return { events, loading, error, reload };
}

export function useEvent(id: string | undefined) {
  const [event, setEvent] = useState<EventMarket | null>(null);
  const [loading, setLoading] = useState(EVENTS_DEPLOYED);

  const reload = useCallback(async () => {
    const n = Number(id);
    if (!EVENTS_DEPLOYED || !Number.isInteger(n) || n < 1) { setEvent(null); setLoading(false); return; }
    try {
      setEvent(mapEvent(n, await readEventsContract().getFunction('getEvent')(n)));
    } catch {
      setEvent(null);
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => { void reload(); }, [reload]);
  return { event, loading, reload };
}

export type EventStatus = 'open' | 'locked' | 'closed' | 'settled' | 'void';

export function eventStatus(e: EventMarket, now = Date.now()): EventStatus {
  if (e.settled) return e.outcome === VOID_OUTCOME ? 'void' : 'settled';
  if (e.locked) return 'locked';
  if (now >= e.closesAt) return 'closed';
  return 'open';
}

export function statusLabel(e: EventMarket): string {
  const s = eventStatus(e);
  if (s === 'void') return 'Voided, stakes refunded';
  if (s === 'settled') return `Resolved: ${e.options[e.outcome - 1] ?? 'unknown'}`;
  if (s === 'locked') return 'Staking closed, waiting for the result';
  if (s === 'closed') return 'Closed, waiting for the result';
  return 'Open';
}

export const utf8Bytes = (s: string) => new TextEncoder().encode(s).length;
