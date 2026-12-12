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

// Bump this when the official RPC / explorer change so wallets are asked to update their saved entry again.
const NET_CONFIG_VERSION = 'zeeve-2026-11';
const NET_SYNCED_KEY = `novyn_net_synced_${NET_CONFIG_VERSION}`;
const NET_TRIED_KEY = `novyn_net_tried_${NET_CONFIG_VERSION}`;

/**
 * Asks the wallet to add/update LitVM with the current RPC and explorer. Wallets that already have chain 4441
 * saved with different URLs show an "update network" approval; the wallet decides, the app cannot force it.
 * Runs once per wallet until approved, and at most once per browser session (unless `force` is set by a click).
 */
export async function syncLitVMNetworkConfig(force = false): Promise<void> {
  const eth = getInjected();
  if (!eth) return;
  try {
    if (localStorage.getItem(NET_SYNCED_KEY) === '1') return;
    if (!force && sessionStorage.getItem(NET_TRIED_KEY) === '1') return;
    sessionStorage.setItem(NET_TRIED_KEY, '1');
  } catch { /* storage unavailable: just try once */ }
  try {
    await eth.request({ method: 'wallet_addEthereumChain', params: [LITVM_NETWORK] });
    try { localStorage.setItem(NET_SYNCED_KEY, '1'); } catch { /* ignore */ }
  } catch {
    // User declined or the wallet does not support updating: they can still use the network as is.
  }
}

/** Adds LitVM with the current RPC and explorer if missing, updates it if outdated, then switches to it. */
export async function ensureLitVMNetwork(): Promise<void> {
  const eth = getInjected();
  if (!eth) throw new Error('No EVM wallet detected.');
  await syncLitVMNetworkConfig(true);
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
  EventClosed: 'Staking is closed for this event.',
  EventAlreadySettled: 'This event is already settled.',
  EventNotSettled: 'This event has not been settled yet.',
  EventNotClosed: 'This event has not closed yet.',
  UnknownEvent: 'This event does not exist.',
  InvalidOption: 'Pick one of the listed options.',
  InvalidOptionCount: 'An event needs between 2 and 6 options.',
  DuplicateOption: 'Every option must be different.',
  InvalidCategory: 'Pick a valid category.',
  InvalidClosesAt: 'The closing date must be between 1 hour and 2 years from now.',
  InvalidQuestion: 'The question must be between 1 and 200 characters.',
  InvalidRules: 'The resolution rules must be between 1 and 400 characters.',
};

const NOT_AUTHORIZED_HELP =
  'Your wallet has not approved this site yet. Unlock your wallet, click Connect Wallet and approve the connection, then try again.';

const RPC_HELP =
  'Your wallet could not reach the LitVM network. In your wallet, edit the LitVM network and set its RPC URL to ' +
  `${LITVM_NETWORK.rpcUrls[0]}, then try again.`;

export function friendlyError(e: any, fallback = 'Transaction failed'): string {
  if (e?.code === 'ACTION_REJECTED' || e?.code === 4001) return 'You rejected the request in your wallet.';
  const name: string | undefined = e?.revert?.name;
  if (name && REVERT_MESSAGES[name]) return REVERT_MESSAGES[name];
  const raw: string = e?.info?.error?.message || e?.error?.message || e?.shortMessage || e?.reason || e?.message || '';
  const code = e?.error?.code ?? e?.info?.error?.code ?? e?.code;
  if (code === 4100 || /not been authorized|unauthorized/i.test(raw)) return NOT_AUTHORIZED_HELP;
  if (/coalesce|failed to fetch|network error|429|rate.?limit|timeout|could not detect network/i.test(raw)) return RPC_HELP;
  if (/insufficient funds|exceeds balance/i.test(raw)) return 'Not enough zkLTC for this amount plus gas. Use the faucet to get more.';
  return raw || fallback;
}

/**
 * Re-asks the wallet to authorize this site and returns a signer for the approved account.
 * Fixes "requested account and/or method has not been authorized" after a wallet lock or site disconnect.
 */
export async function getAuthorizedSigner() {
  const provider = getProvider();
  if (!provider) throw new Error('No EVM wallet detected.');
  const accounts = await requestAccounts();
  if (!accounts[0]) throw new Error('No account approved in your wallet.');
  return provider.getSigner(accounts[0]);
}
