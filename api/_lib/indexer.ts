import { Interface, formatEther, id as keccak, zeroPadValue, toBeHex } from 'ethers';
import { EVENTS_ADDRESS, MARKETS_ADDRESS, DEPLOY_BLOCK, MAX_LOG_RANGE, RPC_URL, SECONDS_PER_BLOCK } from './config.js';
import { cached, getJson, hasRedis, setJson } from './cache.js';
import type { MarketType } from './chain.js';

// Staked(id, user, side/option, amount) has the same signature on both contracts.
const STAKED_TOPIC = keccak('Staked(uint256,address,uint8,uint256)');
const iface = new Interface(['event Staked(uint256 indexed id, address indexed user, uint8 option, uint256 amount)']);

/** Compact stake record: block, log index, user, 0-based option, amount in wei. */
export type StakeRow = { b: number; l: number; u: string; o: number; a: string };

const address = (t: MarketType) => (t === 'price' ? MARKETS_ADDRESS : EVENTS_ADDRESS);

async function rpc<T>(calls: { method: string; params: unknown[] }[]): Promise<T[]> {
  const body = calls.map((c, i) => ({ jsonrpc: '2.0', id: i + 1, method: c.method, params: c.params }));
  const r = await fetch(RPC_URL, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  if (!r.ok) throw new Error(`rpc ${r.status}`);
  const out = (await r.json()) as { id: number; result?: T; error?: { message: string } }[];
  return out
    .sort((a, b) => a.id - b.id)
    .map((x) => {
      if (x.error) throw new Error(x.error.message);
      return x.result as T;
    });
}

export async function headBlock(): Promise<{ number: number; timestamp: number }> {
  const [b] = await rpc<{ number: string; timestamp: string }>([{ method: 'eth_getBlockByNumber', params: ['latest', false] }]);
  return { number: parseInt(b.number, 16), timestamp: parseInt(b.timestamp, 16) };
}

type RawLog = { topics: string[]; data: string; blockNumber: string; logIndex: string };

type Tagged = StakeRow & { id: number };

async function fetchRange(type: MarketType, from: number, to: number, marketId?: number): Promise<Tagged[]> {
  const ranges: [number, number][] = [];
  for (let s = from; s <= to; s += MAX_LOG_RANGE) ranges.push([s, Math.min(s + MAX_LOG_RANGE - 1, to)]);
  const rows: Tagged[] = [];
  const topics: (string | null)[] = [STAKED_TOPIC];
  if (marketId !== undefined) topics.push(zeroPadValue(toBeHex(marketId), 32));
  // JSON-RPC batches of 20 calls keep each request small.
  for (let i = 0; i < ranges.length; i += 20) {
    const slice = ranges.slice(i, i + 20);
    const results = await rpc<RawLog[]>(
      slice.map(([f, t]) => ({
        method: 'eth_getLogs',
        params: [{ address: address(type), topics, fromBlock: '0x' + f.toString(16), toBlock: '0x' + t.toString(16) }],
      })),
    );
    for (const logs of results) {
      for (const log of logs) {
        const p = iface.parseLog({ topics: log.topics, data: log.data });
        if (!p) continue;
        rows.push({
          id: Number(p.args.id),
          b: parseInt(log.blockNumber, 16),
          l: parseInt(log.logIndex, 16),
          u: String(p.args.user).toLowerCase(),
          o: Number(p.args.option),
          a: p.args.amount.toString(),
        });
      }
    }
  }
  return rows;
}

const key = (t: MarketType, id: number) => `stakes:${t}:${id}`;
const cpKey = (t: MarketType) => `idx:${t}:cp`;

/**
 * Advances the persistent index for one contract. Requires Redis. Processes as many 3000-block chunks as the
 * time budget allows and saves a checkpoint, so a long backfill finishes over several calls.
 */
export async function syncIndex(type: MarketType, budgetMs = 15000): Promise<{ checkpoint: number; head: number; complete: boolean }> {
  const head = (await headBlock()).number;
  let checkpoint = (await getJson<number>(cpKey(type))) ?? DEPLOY_BLOCK[type] - 1;
  const started = Date.now();
  const step = MAX_LOG_RANGE * 20; // one batch of 20 ranges
  while (checkpoint < head && Date.now() - started < budgetMs) {
    const from = checkpoint + 1;
    const to = Math.min(from + step - 1, head);
    const rows = await fetchRange(type, from, to);
    const byId = new Map<number, StakeRow[]>();
    for (const r of rows) {
      const { id, ...row } = r;
      byId.set(id, [...(byId.get(id) ?? []), row]);
    }
    for (const [id, add] of byId) {
      const existing = (await getJson<StakeRow[]>(key(type, id))) ?? [];
      const seen = new Set(existing.map((r) => `${r.b}:${r.l}`));
      await setJson(key(type, id), [...existing, ...add.filter((r) => !seen.has(`${r.b}:${r.l}`))]);
    }
    checkpoint = to;
    await setJson(cpKey(type), checkpoint);
  }
  return { checkpoint, head, complete: checkpoint >= head };
}

export type Coverage = { fromBlock: number; toBlock: number; complete: boolean; source: 'index' | 'window' };

/** Stake records for one market. Uses the persistent index when Redis exists, else a bounded recent window. */
export async function getStakeRows(type: MarketType, id: number): Promise<{ rows: StakeRow[]; coverage: Coverage; head: { number: number; timestamp: number } }> {
  const head = await headBlock();
  if (hasRedis) {
    const sync = await syncIndex(type, 12000);
    const rows = (await getJson<StakeRow[]>(key(type, id))) ?? [];
    return { rows, head, coverage: { fromBlock: DEPLOY_BLOCK[type], toBlock: sync.checkpoint, complete: sync.complete, source: 'index' } };
  }
  const windowBlocks = 150_000; // about 10 hours
  const from = Math.max(DEPLOY_BLOCK[type], head.number - windowBlocks);
  const rows = await cached(`window:${type}:${id}:${Math.floor(head.number / 2000)}`, 120, async () => {
    const tagged = await fetchRange(type, from, head.number, id);
    return tagged.map(({ id: _id, ...r }) => r);
  });
  return { rows, head, coverage: { fromBlock: from, toBlock: head.number, complete: from <= DEPLOY_BLOCK[type], source: 'window' } };
}

export type HistoryPoint = { t: number; block: number; pools: number[]; probabilities: number[] };

export type History = {
  points: HistoryPoint[];
  stakeCount: number;
  uniqueStakers: number;
  /** Net stake added per option in the last 24 hours and the last hour. */
  last24h: number[];
  lastHour: number[];
  coverage: Coverage;
};

const eth = (wei: string) => parseFloat(formatEther(BigInt(wei)));

/** Builds a cumulative pool series that always ends exactly at the current onchain pools. */
export function buildHistory(rows: StakeRow[], currentPools: number[], head: { number: number; timestamp: number }, coverage: Coverage): History {
  const n = currentPools.length;
  const sorted = [...rows].sort((a, b) => a.b - b.b || a.l - b.l);
  const tsOf = (block: number) => (head.timestamp - (head.number - block) * SECONDS_PER_BLOCK) * 1000;
  const added = new Array<number>(n).fill(0);
  for (const r of sorted) if (r.o < n) added[r.o] += eth(r.a);
  // Anything staked before the scanned range becomes the opening balance.
  const running = currentPools.map((p, i) => Math.max(0, p - added[i]));
  const probs = (pools: number[]) => {
    const total = pools.reduce((a, b) => a + b, 0);
    return total > 0 ? pools.map((p) => p / total) : pools.map(() => 1 / n);
  };
  const points: HistoryPoint[] = [];
  if (sorted.length > 0) points.push({ t: tsOf(sorted[0].b) - 1000, block: sorted[0].b, pools: [...running], probabilities: probs(running) });
  const dayAgo = head.timestamp * 1000 - 24 * 3600 * 1000;
  const hourAgo = head.timestamp * 1000 - 3600 * 1000;
  const last24h = new Array<number>(n).fill(0);
  const lastHour = new Array<number>(n).fill(0);
  for (const r of sorted) {
    if (r.o >= n) continue;
    const amt = eth(r.a);
    running[r.o] += amt;
    const t = tsOf(r.b);
    if (t >= dayAgo) last24h[r.o] += amt;
    if (t >= hourAgo) lastHour[r.o] += amt;
    points.push({ t, block: r.b, pools: [...running], probabilities: probs(running) });
  }
  points.push({ t: head.timestamp * 1000, block: head.number, pools: [...currentPools], probabilities: probs(currentPools) });
  return { points, stakeCount: sorted.length, uniqueStakers: new Set(sorted.map((r) => r.u)).size, last24h, lastHour, coverage };
}
