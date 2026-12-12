// NovynMarkets contract on LitVM. Set VITE_MARKETS_ADDRESS in .env after deploying.
const raw = (import.meta.env.VITE_MARKETS_ADDRESS as string | undefined)?.trim() ?? '';

export const MARKETS_ADDRESS = raw;
export const MARKETS_DEPLOYED = /^0x[0-9a-fA-F]{40}$/.test(raw);

// Outcome / side enum values used by the contract.
export const SIDE_UP = 1;
export const SIDE_DOWN = 2;
export const OUTCOME_VOID = 3;

// Prices are stored onchain as USD with 8 decimals.
export const PRICE_DECIMALS = 8;

export const MARKETS_ABI = [
  'function createMarket(bytes32 asset, uint64 strike, uint64 expiresAt) payable returns (uint256 id)',
  'function stake(uint256 id, uint8 side) payable',
  'function claim(uint256 id)',
  'function claimBond(uint256 id)',
  'function marketCount() view returns (uint256)',
  'function markets(uint256) view returns (address creator, bytes32 asset, uint64 strikePrice, uint64 expiresAt, uint128 bond, address resolver, bool bondClaimed, bool settled, uint8 outcome, uint8 proposed, uint128 upPool, uint128 downPool)',
  'function stakesOf(uint256 id, address user) view returns (uint128 up, uint128 down)',
  'function claimable(uint256 id, address user) view returns (uint256)',
  'function quoteCreation(address user) view returns (uint256 requiredValue, bool holdsNft)',
  'function creationDeposit() view returns (uint256)',
  'function creationFeeBps() view returns (uint256)',
  'function MIN_STAKE() view returns (uint256)',
  'function paused() view returns (bool)',
  'error StakeTooSmall(uint256 amount)',
  'error MarketExpired(uint256 id)',
  'error MarketAlreadySettled(uint256 id)',
  'error MarketNotSettled(uint256 id)',
  'error MarketNotExpired(uint256 id)',
  'error UnknownMarket(uint256 id)',
  'error IncorrectCreationValue(uint256 expected, uint256 actual)',
  'error InvalidExpiry(uint64 expiresAt)',
  'error NothingToClaim()',
  'error BondAlreadyClaimed(uint256 id)',
  'error NotCreator(uint256 id, address caller)',
  'error EnforcedPause()',
  'event MarketCreated(uint256 indexed id, address indexed creator, bytes32 indexed asset, uint64 strike, uint64 expiresAt, uint128 bond, uint256 fee, bool nftGated, address resolver)',
] as const;

export const MIN_DURATION_SECONDS = 60 * 60;
export const MAX_DURATION_SECONDS = 365 * 24 * 60 * 60;
