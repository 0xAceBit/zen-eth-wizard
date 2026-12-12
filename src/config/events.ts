// NovynEventMarkets contract on LitVM. Set VITE_EVENTS_ADDRESS in .env after deploying.
const raw = (import.meta.env.VITE_EVENTS_ADDRESS as string | undefined)?.trim() ?? '';

export const EVENTS_ADDRESS = raw;
export const EVENTS_DEPLOYED = /^0x[0-9a-fA-F]{40}$/.test(raw);

export const VOID_OUTCOME = 255;
export const MIN_OPTIONS = 2;
export const MAX_OPTIONS = 6;
export const MAX_QUESTION_BYTES = 200;
export const MAX_RULES_BYTES = 400;
export const MAX_OPTION_BYTES = 48;
export const MIN_EVENT_SECONDS = 60 * 60;
export const MAX_EVENT_SECONDS = 730 * 24 * 60 * 60;
export const MIN_EVENT_STAKE = 0.0001;

export const CATEGORIES = ['Crypto', 'Politics', 'Sports', 'Entertainment', 'Other'] as const;
export type CategoryName = (typeof CATEGORIES)[number];

export const EVENTS_ABI = [
  'function createEvent(string question, string rules, string[] options, uint8 category, uint64 closesAt) payable returns (uint256 id)',
  'function stake(uint256 id, uint8 option) payable',
  'function claim(uint256 id)',
  'function claimBond(uint256 id)',
  'function eventCount() view returns (uint256)',
  'function getEvent(uint256 id) view returns (tuple(address creator, uint8 category, uint64 closesAt, uint8 optionCount, bool settled, bool locked, uint8 outcome, uint8 proposed, address resolver, uint128 bond, bool bondClaimed, uint128 totalPool, string question, string rules, string[] options, uint128[] pools) result)',
  'function stakesOf(uint256 id, address user) view returns (uint128[] result)',
  'function claimable(uint256 id, address user) view returns (uint256)',
  'function quoteCreation(address user) view returns (uint256 requiredValue, bool holdsNft)',
  'function creationFeeBps() view returns (uint256)',
  'event EventCreated(uint256 indexed id, address indexed creator, uint8 indexed category, uint64 closesAt, uint128 bond, uint256 fee, bool nftGated, address resolver, string question)',
  'error StakeTooSmall(uint256 amount)',
  'error EventClosed(uint256 id)',
  'error EventAlreadySettled(uint256 id)',
  'error EventNotSettled(uint256 id)',
  'error EventNotClosed(uint256 id)',
  'error UnknownEvent(uint256 id)',
  'error InvalidOption(uint256 option)',
  'error InvalidOptionCount(uint256 count)',
  'error DuplicateOption(uint256 a, uint256 b)',
  'error InvalidCategory(uint8 category)',
  'error InvalidClosesAt(uint64 closesAt)',
  'error InvalidQuestion()',
  'error InvalidRules()',
  'error IncorrectCreationValue(uint256 expected, uint256 actual)',
  'error NothingToClaim()',
  'error BondAlreadyClaimed(uint256 id)',
  'error NotCreator(uint256 id, address caller)',
  'error EnforcedPause()',
] as const;
