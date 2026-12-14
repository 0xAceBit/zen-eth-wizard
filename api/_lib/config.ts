// Server-side chain configuration. Addresses come from the same env vars the frontend uses,
// with the deployed testnet addresses as defaults so the API still works if a variable is missing.
export const CHAIN_ID = 4441;
export const RPC_URL = process.env.LITVM_RPC_URL || 'https://rpc.testnet.liteforge.zeeve.net';

export const MARKETS_ADDRESS = process.env.VITE_MARKETS_ADDRESS || '0x5943C4C7D9b222a37986Ab2f4D8FaA10C9A92532';
export const EVENTS_ADDRESS = process.env.VITE_EVENTS_ADDRESS || '0x950ABA5d7465D72cB3e6Af1865BEe5be027dAE8c';

// Blocks where each contract was deployed. Log scans never start before these.
export const DEPLOY_BLOCK = { price: 80497415, event: 80531781 } as const;

// LitVM serves about 4 blocks per second, and eth_getLogs rejects ranges over 3000 blocks.
export const SECONDS_PER_BLOCK = 0.2505;
export const MAX_LOG_RANGE = 3000;

export const SITE_URL = (process.env.VITE_SITE_URL || (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : '')).replace(/\/$/, '');

export const EVENT_CATEGORIES = ['Crypto', 'Politics', 'Sports', 'Entertainment', 'Other'] as const;
