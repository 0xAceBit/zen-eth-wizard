import { Contract, JsonRpcProvider, decodeBytes32String, encodeBytes32String, formatEther } from 'ethers';
import { useCallback, useEffect, useState } from 'react';
import { LITVM_CHAIN_ID, LITVM_NETWORK } from '../config/network';
import { MARKETS_ABI, MARKETS_ADDRESS, MARKETS_DEPLOYED, OUTCOME_VOID, PRICE_DECIMALS, SIDE_UP } from '../config/contract';
import type { Asset, Market } from '../data/markets';
import { getProvider } from './wallet';

// No price oracle exists onchain; the app shows these reference prices next to onchain markets.
export const REFERENCE_PRICES: Record<Asset, number> = { BTC: 109840, ETH: 4120, SOL: 284, LTC: 118.4 };
export const ASSET_LIST: Asset[] = ['BTC', 'ETH', 'SOL', 'LTC'];

export const CHAIN_ID_PREFIX = 'chain-';

let readProvider: JsonRpcProvider | null = null;
function getReadProvider(): JsonRpcProvider {
  if (!readProvider) {
    readProvider = new JsonRpcProvider(LITVM_NETWORK.rpcUrls[0], LITVM_CHAIN_ID, { staticNetwork: true });
  }
  return readProvider;
}

export function readContract(): Contract {
  return new Contract(MARKETS_ADDRESS, MARKETS_ABI, getReadProvider());
}

export async function writeContract(): Promise<Contract> {
  const provider = getProvider();
  if (!provider) throw new Error('No wallet provider');
  const signer = await provider.getSigner();
  return new Contract(MARKETS_ADDRESS, MARKETS_ABI, signer);
}

export const encodeAsset = (asset: string) => encodeBytes32String(asset);

export const toOnchainPrice = (usd: number) => BigInt(Math.round(usd * 10 ** PRICE_DECIMALS));

export type OnchainInfo = {
  onchainId: number;
  creator: string;
  bond: string; // zkLTC
  bondClaimed: boolean;
  settled: boolean;
  outcome: number; // 0 none, 1 up, 2 down, 3 void
};

export type OnchainMarket = Market & OnchainInfo;

const fmtPrice = (n: number) => n.toLocaleString(undefined, { maximumFractionDigits: 2 });

function mapMarket(id: number, r: any): OnchainMarket | null {
  let assetStr: string;
  try { assetStr = decodeBytes32String(r.asset); } catch { return null; }
  if (!ASSET_LIST.includes(assetStr as Asset)) return null;
  const asset = assetStr as Asset;
  const strike = Number(r.strikePrice) / 10 ** PRICE_DECIMALS;
  const expiresAt = Number(r.expiresAt) * 1000;
  return {
    id: `${CHAIN_ID_PREFIX}${id}`,
    asset,
    question: `Will ${asset} be at or above $${fmtPrice(strike)} at ${new Date(expiresAt).toLocaleDateString()}?`,
    strikePrice: strike,
    currentPrice: REFERENCE_PRICES[asset],
    expiresAt,
    totalUpStake: parseFloat(formatEther(r.upPool)),
    totalDownStake: parseFloat(formatEther(r.downPool)),
    participants: 0,
    onchainId: id,
    creator: r.creator,
    bond: formatEther(r.bond),
    bondClaimed: r.bondClaimed,
    settled: r.settled,
    outcome: Number(r.outcome),
  };
}

export async function fetchOnchainMarkets(): Promise<OnchainMarket[]> {
  if (!MARKETS_DEPLOYED) return [];
  const c = readContract();
  const count = Number(await c.marketCount());
  const ids = Array.from({ length: count }, (_, i) => i + 1).reverse().slice(0, 60);
  const rows = await Promise.all(ids.map((id) => c.markets(id).then((r) => mapMarket(id, r)).catch(() => null)));
  return rows.filter((m): m is OnchainMarket => m !== null);
}

export function useOnchainMarkets() {
  const [markets, setMarkets] = useState<OnchainMarket[]>([]);
  const [loading, setLoading] = useState(MARKETS_DEPLOYED);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    if (!MARKETS_DEPLOYED) return;
    setLoading(true);
    try {
      setMarkets(await fetchOnchainMarkets());
      setError(null);
    } catch (e: any) {
      setError(e?.shortMessage || e?.message || 'Could not load markets');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void reload(); }, [reload]);
  return { markets, loading, error, reload };
}

export const isOnchainId = (id: string | undefined) => !!id && id.startsWith(CHAIN_ID_PREFIX);

export function outcomeLabel(m: OnchainInfo): string {
  if (!m.settled) return 'Open';
  if (m.outcome === OUTCOME_VOID) return 'Voided, stakes refunded';
  return m.outcome === SIDE_UP ? 'Resolved: UP' : 'Resolved: DOWN';
}

export function useOnchainMarket(id: string | undefined) {
  const [market, setMarket] = useState<OnchainMarket | null>(null);
  const [loading, setLoading] = useState(isOnchainId(id) && MARKETS_DEPLOYED);

  const reload = useCallback(async () => {
    if (!MARKETS_DEPLOYED || !id || !isOnchainId(id)) { setMarket(null); setLoading(false); return; }
    const n = Number(id.slice(CHAIN_ID_PREFIX.length));
    if (!Number.isInteger(n) || n < 1) { setMarket(null); setLoading(false); return; }
    try {
      const r = await readContract().markets(n);
      setMarket(r.creator === '0x0000000000000000000000000000000000000000' ? null : mapMarket(n, r));
    } catch {
      setMarket(null);
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => { void reload(); }, [reload]);
  return { market, loading, reload };
}
