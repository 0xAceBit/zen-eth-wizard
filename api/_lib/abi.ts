export const PRICE_ABI = [
  'function marketCount() view returns (uint256)',
  'function markets(uint256) view returns (address creator, bytes32 asset, uint64 strikePrice, uint64 expiresAt, uint128 bond, address resolver, bool bondClaimed, bool settled, uint8 outcome, uint8 proposed, uint128 upPool, uint128 downPool)',
  'function agent() view returns (address)',
  'function resolver() view returns (address)',
  'event Staked(uint256 indexed id, address indexed user, uint8 side, uint256 amount)',
  'event MarketCreated(uint256 indexed id, address indexed creator, bytes32 indexed asset, uint64 strike, uint64 expiresAt, uint128 bond, uint256 fee, bool nftGated, address resolver)',
] as const;

export const EVENT_ABI = [
  'function eventCount() view returns (uint256)',
  'function getEvent(uint256 id) view returns (tuple(address creator, uint8 category, uint64 closesAt, uint8 optionCount, bool settled, bool locked, uint8 outcome, uint8 proposed, address resolver, uint128 bond, bool bondClaimed, uint128 totalPool, string question, string rules, string[] options, uint128[] pools) result)',
  'function agent() view returns (address)',
  'function resolver() view returns (address)',
  'event Staked(uint256 indexed id, address indexed user, uint8 option, uint256 amount)',
] as const;
