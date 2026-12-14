// Wallets allowed to open the resolver console, in addition to every market's own resolver address.
// This only controls what the interface shows. Settling a market is enforced onchain: only the resolver
// saved in each market can approve or resolve it.
export const RESOLVER_CONSOLE_ADMINS = ['0x362f5b4391ac51a56b13f9a63e98bb95731e86a3'];
