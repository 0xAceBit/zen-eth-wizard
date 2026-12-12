import { BrowserProvider, JsonRpcProvider } from 'ethers';
import { LITVM_CHAIN_ID, LITVM_CHAIN_ID_HEX, LITVM_NETWORK } from '../config/network';

export type Eip1193Provider = {
  request: (args: { method: string; params?: unknown[] | object }) => Promise<any>;
  on?: (event: string, handler: (...a: any[]) => void) => void;
  removeListener?: (event: string, handler: (...a: any[]) => void) => void;
};

declare global {
  interface Window {
    ethereum?: Eip1193Provider;
  }
}

export function getInjected(): Eip1193Provider | null {
  if (typeof window === 'undefined') return null;
  return window.ethereum ?? null;
}

export function getProvider(): BrowserProvider | null {
  const eth = getInjected();
  if (!eth) return null;
  return new BrowserProvider(eth as any);
}

export async function requestAccounts(): Promise<string[]> {
  const eth = getInjected();
  if (!eth) throw new Error('No EVM wallet detected. Install MetaMask, Rabby, Coinbase Wallet or Rainbow.');
  const accounts: string[] = await eth.request({ method: 'eth_requestAccounts' });
  return accounts;
}

/**
 * One-click add LitVM network. Tries to switch first, and if the chain is
 * unknown (error 4902) it adds it with full RPC + native-token params.
 */
export async function ensureLitVMNetwork(): Promise<void> {
  const eth = getInjected();
  if (!eth) throw new Error('No EVM wallet detected.');
  try {
    await eth.request({
      method: 'wallet_switchEthereumChain',
      params: [{ chainId: LITVM_CHAIN_ID_HEX }],
    });
  } catch (err: any) {
    // 4902: chain not added yet
    if (err?.code === 4902 || err?.data?.originalError?.code === 4902) {
      await eth.request({
        method: 'wallet_addEthereumChain',
        params: [LITVM_NETWORK],
      });
    } else {
      throw err;
    }
  }
}

export function shortAddr(addr: string | null | undefined): string {
  if (!addr) return '';
  return `${addr.slice(0, 6)}…${addr.slice(-4)}`;
}

// Read-only provider that talks to LitVM directly (not through the wallet), so balances and
// market data keep working even if the wallet's own RPC for LitVM is rate-limited.
let readProvider: JsonRpcProvider | null = null;
export function getReadProvider(): JsonRpcProvider {
  if (!readProvider) {
    readProvider = new JsonRpcProvider(LITVM_NETWORK.rpcUrls[0], LITVM_CHAIN_ID, { staticNetwork: true });
  }
  return readProvider;
}

const REVERT_MESSAGES: Record<string, string> = {
  StakeTooSmall: 'The minimum stake is 0.0001 zkLTC.',
  MarketExpired: 'This market has expired, so staking is closed.',
  MarketAlreadySettled: 'This market is already settled.',
  MarketNotSettled: 'This market has not been settled yet.',
  MarketNotExpired: 'This market has not expired yet.',
  UnknownMarket: 'This market does not exist.',
  IncorrectCreationValue: 'The creation deposit changed. Refresh the page and try again.',
  InvalidExpiry: 'Expiry must be between 1 hour and 1 year from now.',
  NothingToClaim: 'There is nothing to claim here.',
  BondAlreadyClaimed: 'The bond was already reclaimed.',
  NotCreator: 'Only the market creator can do this.',
  EnforcedPause: 'The contract is paused right now.',
};

const RPC_HELP =
  'Your wallet could not reach the LitVM network. In your wallet, edit the LitVM network and set its RPC URL to ' +
  `${LITVM_NETWORK.rpcUrls[0]}, then try again.`;

export function friendlyError(e: any, fallback = 'Transaction failed'): string {
  if (e?.code === 'ACTION_REJECTED' || e?.code === 4001) return 'You rejected the request in your wallet.';
  const name: string | undefined = e?.revert?.name;
  if (name && REVERT_MESSAGES[name]) return REVERT_MESSAGES[name];
  const raw: string = e?.info?.error?.message || e?.error?.message || e?.shortMessage || e?.reason || e?.message || '';
  if (/coalesce|failed to fetch|network error|429|rate.?limit|timeout|could not detect network/i.test(raw)) return RPC_HELP;
  if (/insufficient funds|exceeds balance/i.test(raw)) return 'Not enough zkLTC for this amount plus gas. Use the faucet to get more.';
  return raw || fallback;
}
