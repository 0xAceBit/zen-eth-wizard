import { Contract, JsonRpcProvider, decodeBytes32String, formatEther } from 'ethers';
import { EVENT_ABI, PRICE_ABI } from './abi.js';
import { CHAIN_ID, EVENTS_ADDRESS, EVENT_CATEGORIES, MARKETS_ADDRESS, RPC_URL, SITE_URL } from './config.js';

export type MarketType = 'price' | 'event';
export type MarketStatus = 'open' | 'locked' | 'closed' | 'settled' | 'void';

/** One normalized shape for both price markets and event markets, used by the API and the widgets. */
export type MarketView = {
  type: MarketType;
  id: number;
  title: string;
  category: string;
  asset: string | null;
  strikeUsd: number | null;
  labels: string[];
  pools: number[];
  totalPool: number;
  impliedProbabilities: number[];
  closesAt: string;
  status: MarketStatus;
  /** 1-based winning option, or null while unsettled or voided. */
  winningOption: number | null;
  creator: string;
  resolver: string;
  proposedOption: number | null;
  rules: string | null;
  url: string;
};

let provider: JsonRpcProvider | null = null;
export function getProvider(): JsonRpcProvider {
  if (!provider) provider = new JsonRpcProvider(RPC_URL, CHAIN_ID, { staticNetwork: true });
  return provider;
}

const priceContract = () => new Contract(MARKETS_ADDRESS, PRICE_ABI, getProvider());
const eventContract = () => new Contract(EVENTS_ADDRESS, EVENT_ABI, getProvider());

const num = (v: bigint) => parseFloat(formatEther(v));
const VOID = 255;

function probabilities(pools: number[]): number[] {
  const total = pools.reduce((a, b) => a + b, 0);
  if (total <= 0) return pools.map(() => 1 / pools.length);
  return pools.map((p) => p / total);
}

const usd = (n: number) => `$${n.toLocaleString('en-US', { maximumFractionDigits: 2 })}`;

export async function getPriceMarket(id: number): Promise<MarketView | null> {
  const m = await priceContract().markets(id);
  if (m.creator === '0x0000000000000000000000000000000000000000') return null;
  const asset = decodeBytes32String(m.asset);
  const strikeUsd = Number(m.strikePrice) / 1e8;
  const closesMs = Number(m.expiresAt) * 1000;
  const pools = [num(m.upPool), num(m.downPool)];
  const outcome = Number(m.outcome);
  const proposed = Number(m.proposed);
  let status: MarketStatus = 'open';
  if (m.settled) status = outcome === 3 ? 'void' : 'settled';
  else if (Date.now() >= closesMs) status = 'closed';
  return {
    type: 'price',
    id,
    title: `Will ${asset} be at or above ${usd(strikeUsd)} on ${new Date(closesMs).toISOString().slice(0, 10)}?`,
    category: 'Crypto',
    asset,
    strikeUsd,
    labels: ['UP', 'DOWN'],
    pools,
    totalPool: pools[0] + pools[1],
    impliedProbabilities: probabilities(pools),
    closesAt: new Date(closesMs).toISOString(),
    status,
    winningOption: m.settled && (outcome === 1 || outcome === 2) ? outcome : null,
    creator: m.creator,
    resolver: m.resolver,
    proposedOption: proposed === 1 || proposed === 2 ? proposed : null,
    rules: 'UP wins if the asset price is at or above the strike at expiry. The resolver decides the outcome.',
    url: `${SITE_URL}/markets/chain-${id}`,
  };
}

export async function getEventMarket(id: number): Promise<MarketView | null> {
  let r;
  try {
    r = await eventContract().getFunction('getEvent')(id);
  } catch {
    return null;
  }
  const closesMs = Number(r.closesAt) * 1000;
  const pools = [...r.pools].map((p: bigint) => num(p));
  const outcome = Number(r.outcome);
  const proposed = Number(r.proposed);
  let status: MarketStatus = 'open';
  if (r.settled) status = outcome === VOID ? 'void' : 'settled';
  else if (r.locked) status = 'locked';
  else if (Date.now() >= closesMs) status = 'closed';
  return {
    type: 'event',
    id,
    title: r.question,
    category: EVENT_CATEGORIES[Number(r.category)] ?? 'Other',
    asset: null,
    strikeUsd: null,
    labels: [...r.options] as string[],
    pools,
    totalPool: pools.reduce((a, b) => a + b, 0),
    impliedProbabilities: probabilities(pools),
    closesAt: new Date(closesMs).toISOString(),
    status,
    winningOption: r.settled && outcome >= 1 && outcome <= pools.length ? outcome : null,
    creator: r.creator,
    resolver: r.resolver,
    proposedOption: proposed >= 1 && proposed <= pools.length ? proposed : null,
    rules: r.rules,
    url: `${SITE_URL}/events/${id}`,
  };
}

export const getMarket = (type: MarketType, id: number) => (type === 'price' ? getPriceMarket(id) : getEventMarket(id));

export async function countMarkets(type: MarketType): Promise<number> {
  return Number(await (type === 'price' ? priceContract().marketCount() : eventContract().eventCount()));
}

/** Newest first, capped. Reads run in parallel. */
export async function listMarkets(type: MarketType, limit = 60): Promise<MarketView[]> {
  const count = await countMarkets(type);
  const ids = Array.from({ length: Math.min(count, limit) }, (_, i) => count - i);
  const rows = await Promise.all(ids.map((id) => getMarket(type, id).catch(() => null)));
  return rows.filter((m): m is MarketView => m !== null);
}

export async function listAllMarkets(limitPerType = 60): Promise<MarketView[]> {
  const [p, e] = await Promise.all([listMarkets('price', limitPerType), listMarkets('event', limitPerType)]);
  return [...p, ...e];
}
