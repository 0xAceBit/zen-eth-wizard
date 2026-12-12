// LitVM LiteForge Testnet. Official details: https://docs.litvm.com/get-started-on-testnet/network-configuration
export const LITVM_CHAIN_ID = 4441;
export const LITVM_CHAIN_ID_HEX = '0x1159';

export const LITVM_NETWORK = {
  chainId: LITVM_CHAIN_ID_HEX,
  chainName: 'LitVM LiteForge',
  nativeCurrency: {
    name: 'zkLTC',
    symbol: 'zkLTC',
    decimals: 18,
  },
  // The app also reads from the first RPC. The old Caldera RPC is retired; LiteForge now runs on Zeeve.
  rpcUrls: ['https://rpc.testnet.liteforge.zeeve.net'],
  blockExplorerUrls: ['https://explorer.testnet.liteforge.zeeve.net'],
} as const;

export const LITVM_FAUCET_URL = 'https://faucet.testnet.liteforge.zeeve.net/';
export const LITVM_EXPLORER = LITVM_NETWORK.blockExplorerUrls[0];

export const txUrl = (hash: string) => `${LITVM_EXPLORER}/tx/${hash}`;
export const addressUrl = (addr: string) => `${LITVM_EXPLORER}/address/${addr}`;
