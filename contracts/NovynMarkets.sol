// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";
import {Ownable2Step} from "@openzeppelin/contracts/access/Ownable2Step.sol";
import {Pausable} from "@openzeppelin/contracts/utils/Pausable.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import {IERC721} from "@openzeppelin/contracts/token/ERC721/IERC721.sol";
import {IERC165} from "@openzeppelin/contracts/utils/introspection/IERC165.sol";

/// @title NovynMarkets
/// @notice Native-zkLTC UP/DOWN markets for LitVM Liteforge Testnet (chain ID 4441).
/// @dev Non-upgradeable. Prices are USD with eight decimals; each market's fixed resolver
/// decides outcomes off-chain (Up means price at expiry is at or above strike).
/// Uses OpenZeppelin Contracts 5.6.1 and storage-based reentrancy protection.
/// Funds are accounted for exclusively through stored fees, bonds and stakes.
contract NovynMarkets is Ownable2Step, Pausable, ReentrancyGuard {
    /// @notice None is unset; Up and Down are stake sides; Void refunds both sides.
    enum Outcome { None, Up, Down, Void }

    /// @notice A market's metadata, creator bond, settlement and immutable-on-settlement pools.
    struct Market {
        address creator;
        bytes32 asset;
        uint64 strikePrice;
        uint64 expiresAt;
        uint128 bond;
        address resolver;
        bool bondClaimed;
        bool settled;
        Outcome outcome;
        Outcome proposed;
        uint128 upPool;
        uint128 downPool;
    }

    /// @notice Minimum individual stake in native zkLTC base units (18 decimals).
    uint256 public constant MIN_STAKE = 0.0001 ether;
    /// @notice Minimum market lifetime at creation.
    uint256 public constant MIN_DURATION = 1 hours;
    /// @notice Maximum market lifetime at creation.
    uint256 public constant MAX_DURATION = 365 days;
    /// @notice Time after expiry at which anyone can void an unresolved market.
    uint256 public constant RESOLUTION_GRACE = 14 days;
    /// @notice Maximum creation fee, in basis points of the creation deposit.
    uint256 public constant MAX_FEE_BPS = 2000;
    /// @notice Maximum creation deposit in native zkLTC base units.
    uint256 public constant MAX_CREATION_DEPOSIT = 100 ether;

    /// @notice Markets indexed from one; creator zero denotes an unknown ID.
    mapping(uint256 => Market) public markets;
    /// @notice Unclaimed UP stakes per market and account.
    mapping(uint256 => mapping(address => uint128)) public upStake;
    /// @notice Unclaimed DOWN stakes per market and account.
    mapping(uint256 => mapping(address => uint128)) public downStake;
    /// @notice Number of markets created.
    uint256 public marketCount;
    /// @notice Creation fees awaiting permissionless withdrawal to feeRecipient.
    uint256 public accruedFees;
    /// @notice Exact payment required from a creator without the configured NFT.
    uint256 public creationDeposit = 0.05 ether;
    /// @notice Fee fraction of the deposit in basis points; the remainder is a bond.
    uint256 public creationFeeBps = 1000;
    /// @notice Destination of all currently accrued fees.
    address public feeRecipient;
    /// @notice Trusted resolver snapshotted by newly created markets only.
    address public resolver;
    /// @notice Optional proposal-only account; zero disables proposals.
    address public agent;
    /// @notice Account authorized to pause or unpause creation and staking only.
    address public pauser;
    /// @notice Optional ERC-721 gate; zero disables the free-creation exemption.
    address public creatorNft;

    error ZeroAddress();
    error InvalidAsset();
    error InvalidStrikePrice();
    error InvalidExpiry(uint64 expiresAt);
    error IncorrectCreationValue(uint256 expected, uint256 actual);
    error UnknownMarket(uint256 id);
    error MarketAlreadySettled(uint256 id);
    error MarketNotSettled(uint256 id);
    error MarketExpired(uint256 id);
    error MarketNotExpired(uint256 id);
    error InvalidSide();
    error InvalidOutcome();
    error StakeTooSmall(uint256 amount);
    error StakeOverflow();
    error UnauthorizedResolver(address caller);
    error UnauthorizedAgent(address caller);
    error UnauthorizedPauser(address caller);
    error NotCreator(uint256 id, address caller);
    error NoProposal(uint256 id);
    error ProposalMismatch(Outcome expected, Outcome actual);
    error GracePeriodNotElapsed(uint256 id);
    error NothingToClaim();
    error BondAlreadyClaimed(uint256 id);
    error InvalidCreationDeposit(uint256 amount);
    error InvalidFeeBps(uint256 bps);
    error InvalidCreatorNft(address nft);
    error NativeTransferFailed(address to, uint256 amount);
    error OwnershipRenunciationDisabled();

    event MarketCreated(
        uint256 indexed id,
        address indexed creator,
        bytes32 indexed asset,
        uint64 strike,
        uint64 expiresAt,
        uint128 bond,
        uint256 fee,
        bool nftGated,
        address resolver
    );
    event Staked(uint256 indexed id, address indexed user, Outcome side, uint256 amount);
    event OutcomeProposed(uint256 indexed id, address indexed agent, Outcome outcome);
    event MarketSettled(uint256 indexed id, Outcome outcome, address indexed by);
    event Claimed(uint256 indexed id, address indexed user, uint256 amount);
    event BondClaimed(uint256 indexed id, address indexed creator, uint256 amount);
    event FeesWithdrawn(address indexed to, uint256 amount);
    event CreationDepositUpdated(uint256 previousDeposit, uint256 newDeposit);
    event CreationFeeBpsUpdated(uint256 previousBps, uint256 newBps);
    event FeeRecipientUpdated(address indexed previousRecipient, address indexed newRecipient);
    event ResolverUpdated(address indexed previousResolver, address indexed newResolver);
    event AgentUpdated(address indexed previousAgent, address indexed newAgent);
    event PauserUpdated(address indexed previousPauser, address indexed newPauser);
    event CreatorNftUpdated(address indexed previousNft, address indexed newNft);

    /// @param initialOwner Initial two-step owner and initial pauser; must be nonzero.
    /// @param feeRecipient_ Initial fee destination; must be nonzero.
    /// @param resolver_ Initial trusted resolver; must be nonzero.
    constructor(address initialOwner, address feeRecipient_, address resolver_) Ownable(initialOwner) {
        if (feeRecipient_ == address(0) || resolver_ == address(0)) revert ZeroAddress();
        feeRecipient = feeRecipient_;
        resolver = resolver_;
        pauser = initialOwner;
    }

    modifier onlyResolver(uint256 id) {
        if (msg.sender != _market(id).resolver) revert UnauthorizedResolver(msg.sender);
        _;
    }

    modifier onlyAgent() {
        if (msg.sender != agent) revert UnauthorizedAgent(msg.sender);
        _;
    }

    modifier onlyPauser() {
        if (msg.sender != pauser) revert UnauthorizedPauser(msg.sender);
        _;
    }

    /// @notice Create a market, paying the exact deposit unless exempt as an NFT holder.
    /// @param asset Nonzero asset identifier, for example bytes32("BTC").
    /// @param strike Nonzero USD strike price with eight decimals.
    /// @param expiresAt Expiry between one hour and 365 days from now, inclusive.
    /// @return id Newly created market ID, starting at one.
    function createMarket(bytes32 asset, uint64 strike, uint64 expiresAt)
        external payable whenNotPaused returns (uint256 id)
    {
        if (asset == bytes32(0)) revert InvalidAsset();
        if (strike == 0) revert InvalidStrikePrice();
        if (
            uint256(expiresAt) < block.timestamp + MIN_DURATION
                || uint256(expiresAt) > block.timestamp + MAX_DURATION
        ) revert InvalidExpiry(expiresAt);

        (uint256 requiredValue, bool nftGated) = quoteCreation(msg.sender);
        if (msg.value != requiredValue) revert IncorrectCreationValue(requiredValue, msg.value);
        uint256 fee = (requiredValue * creationFeeBps) / 10_000;
        // The deposit cap ensures this narrowing conversion cannot truncate.
        uint128 bond = uint128(requiredValue - fee);
        accruedFees += fee;
        id = ++marketCount;
        Market storage market = markets[id];
        market.creator = msg.sender;
        market.asset = asset;
        market.strikePrice = strike;
        market.expiresAt = expiresAt;
        market.bond = bond;
        market.resolver = resolver;
        emit MarketCreated(id, msg.sender, asset, strike, expiresAt, bond, fee, nftGated, market.resolver);
    }

    /// @notice Add at least MIN_STAKE to one side before expiry. Both sides may be held.
    /// @param id Existing market ID.
    /// @param side Up or Down only.
    function stake(uint256 id, Outcome side) external payable whenNotPaused {
        Market storage market = _market(id);
        if (market.settled) revert MarketAlreadySettled(id);
        if (block.timestamp >= market.expiresAt) revert MarketExpired(id);
        if (side != Outcome.Up && side != Outcome.Down) revert InvalidSide();
        if (msg.value < MIN_STAKE) revert StakeTooSmall(msg.value);
        uint256 currentPool = side == Outcome.Up ? market.upPool : market.downPool;
        if (msg.value > uint256(type(uint128).max) - currentPool) revert StakeOverflow();
        uint128 amount = uint128(msg.value);
        // Each account's stake is bounded by its side's checked aggregate pool.
        if (side == Outcome.Up) {
            market.upPool += amount;
            upStake[id][msg.sender] += amount;
        } else {
            market.downPool += amount;
            downStake[id][msg.sender] += amount;
        }
        emit Staked(id, msg.sender, side, msg.value);
    }

    /// @notice Record or replace a proposal after expiry; this never settles or moves funds.
    function proposeOutcome(uint256 id, Outcome outcome) external onlyAgent {
        Market storage market = _market(id);
        _requireResolvable(market, id);
        _requireOutcome(outcome);
        market.proposed = outcome;
        emit OutcomeProposed(id, msg.sender, outcome);
    }

    /// @notice The market's fixed resolver approves the named proposal, protecting against replacement.
    function approveOutcome(uint256 id, Outcome expected) external onlyResolver(id) {
        Market storage market = _market(id);
        _requireResolvable(market, id);
        Outcome proposed = market.proposed;
        if (proposed == Outcome.None) revert NoProposal(id);
        if (expected != proposed) revert ProposalMismatch(expected, proposed);
        _settle(market, id, proposed);
    }

    /// @notice The market's fixed resolver settles after expiry, overriding any existing proposal.
    function resolveMarket(uint256 id, Outcome outcome) external onlyResolver(id) {
        Market storage market = _market(id);
        _requireResolvable(market, id);
        _requireOutcome(outcome);
        _settle(market, id, outcome);
    }

    /// @notice Void any unsettled market, including before expiry and while paused.
    function voidMarket(uint256 id) external onlyOwner {
        Market storage market = _market(id);
        if (market.settled) revert MarketAlreadySettled(id);
        _settle(market, id, Outcome.Void);
    }

    /// @notice Permissionlessly void an unresolved market at expiry plus 14 days or later.
    function voidStale(uint256 id) external {
        Market storage market = _market(id);
        if (market.settled) revert MarketAlreadySettled(id);
        if (block.timestamp < uint256(market.expiresAt) + RESOLUTION_GRACE) {
            revert GracePeriodNotElapsed(id);
        }
        _settle(market, id, Outcome.Void);
    }

    /// @notice Pull all winnings, or both-side refunds if voided, even while paused.
    /// @dev Stakes are cleared before sending. Failed sends revert all effects.
    /// Rounding dust is permanently retained; market pools stay fixed after settlement.
    function claim(uint256 id) external nonReentrant {
        Market storage market = _market(id);
        if (!market.settled) revert MarketNotSettled(id);
        uint256 amount = _claimable(market, id, msg.sender);
        if (amount == 0) revert NothingToClaim();
        delete upStake[id][msg.sender];
        delete downStake[id][msg.sender];
        emit Claimed(id, msg.sender, amount);
        _sendNative(msg.sender, amount);
    }

    /// @notice Reclaim your snapshotted bond after expiry or immediately following a void.
    /// @dev Does not require settlement after expiry and is never blocked by pausing.
    function claimBond(uint256 id) external nonReentrant {
        Market storage market = _market(id);
        if (msg.sender != market.creator) revert NotCreator(id, msg.sender);
        if (market.bondClaimed) revert BondAlreadyClaimed(id);
        if (block.timestamp < market.expiresAt && market.outcome != Outcome.Void) {
            revert MarketNotExpired(id);
        }
        uint256 amount = market.bond;
        if (amount == 0) revert NothingToClaim();
        market.bond = 0;
        market.bondClaimed = true;
        emit BondClaimed(id, msg.sender, amount);
        _sendNative(msg.sender, amount);
    }

    /// @notice Anyone may send all accrued fees to the configured recipient, even while paused.
    function withdrawFees() external nonReentrant {
        uint256 amount = accruedFees;
        if (amount == 0) revert NothingToClaim();
        address recipient = feeRecipient;
        accruedFees = 0;
        emit FeesWithdrawn(recipient, amount);
        _sendNative(recipient, amount);
    }

    /// @notice Return the complete market, including its fixed resolver; unknown IDs revert.
    function getMarket(uint256 id) external view returns (Market memory) {
        return _market(id);
    }

    /// @notice Return an account's remaining UP and DOWN stakes; unknown IDs revert.
    function stakesOf(uint256 id, address user) external view returns (uint128 up, uint128 down) {
        _market(id);
        return (upStake[id][user], downStake[id][user]);
    }

    /// @notice Quote the exact creation payment and whether the NFT exemption applies.
    /// @dev NFT balance queries use at most 30,000 gas; unset, failed or short returns mean non-holder.
    function quoteCreation(address user) public view returns (uint256 requiredValue, bool holdsNft) {
        address nft = creatorNft;
        if (nft != address(0)) {
            (bool success, bytes memory returndata) = nft.staticcall{gas: 30_000}(
                abi.encodeCall(IERC721.balanceOf, (user))
            );
            if (success && returndata.length >= 32) {
                holdsNft = abi.decode(returndata, (uint256)) > 0;
            }
        }
        requiredValue = holdsNft ? 0 : creationDeposit;
    }

    /// @notice Return the current claim payout; zero before settlement or after claiming.
    /// @dev Unknown IDs revert. Bond claims are not included.
    function claimable(uint256 id, address user) external view returns (uint256) {
        Market storage market = _market(id);
        return _claimable(market, id, user);
    }

    /// @notice Set the deposit for future creations only, in native zkLTC base units.
    function setCreationDeposit(uint256 amount) external onlyOwner {
        if (amount == 0 || amount > MAX_CREATION_DEPOSIT) revert InvalidCreationDeposit(amount);
        emit CreationDepositUpdated(creationDeposit, amount);
        creationDeposit = amount;
    }

    /// @notice Set the fee for future creations only, capped at 20% of the deposit.
    function setCreationFeeBps(uint256 bps) external onlyOwner {
        if (bps > MAX_FEE_BPS) revert InvalidFeeBps(bps);
        emit CreationFeeBpsUpdated(creationFeeBps, bps);
        creationFeeBps = bps;
    }

    /// @notice Set the nonzero recipient for current and future accrued fees.
    function setFeeRecipient(address recipient) external onlyOwner {
        if (recipient == address(0)) revert ZeroAddress();
        emit FeeRecipientUpdated(feeRecipient, recipient);
        feeRecipient = recipient;
    }

    /// @notice Set the nonzero resolver for future markets only; existing snapshots stay fixed.
    /// @dev Lost resolver keys require owner voiding or permissionless voidStale after the grace period.
    function setResolver(address newResolver) external onlyOwner {
        if (newResolver == address(0)) revert ZeroAddress();
        emit ResolverUpdated(resolver, newResolver);
        resolver = newResolver;
    }

    /// @notice Set the proposal agent; zero disables new proposals without clearing old ones.
    function setAgent(address newAgent) external onlyOwner {
        emit AgentUpdated(agent, newAgent);
        agent = newAgent;
    }

    /// @notice Set a nonzero pauser; ownership transfers do not automatically change this role.
    function setPauser(address newPauser) external onlyOwner {
        if (newPauser == address(0)) revert ZeroAddress();
        emit PauserUpdated(pauser, newPauser);
        pauser = newPauser;
    }

    /// @notice Set an ERC-721 creation exemption, or zero to disable the exemption.
    /// @dev Nonzero addresses must successfully advertise the ERC-721 interface via ERC-165.
    function setCreatorNft(address nft) external onlyOwner {
        if (nft != address(0)) {
            if (nft.code.length == 0) revert InvalidCreatorNft(nft);
            try IERC165(nft).supportsInterface(type(IERC721).interfaceId) returns (bool supported) {
                if (!supported) revert InvalidCreatorNft(nft);
            } catch {
                revert InvalidCreatorNft(nft);
            }
        }
        emit CreatorNftUpdated(creatorNft, nft);
        creatorNft = nft;
    }

    /// @notice Pause market creation and staking only; callable by the configured pauser.
    function pause() external onlyPauser {
        _pause();
    }

    /// @notice Resume market creation and staking; callable by the configured pauser.
    function unpause() external onlyPauser {
        _unpause();
    }

    /// @notice Ownership renunciation is disabled; use the inherited two-step transfer instead.
    function renounceOwnership() public override onlyOwner {
        revert OwnershipRenunciationDisabled();
    }

    /// @dev Resolve a known market reference, rejecting zero and never-created IDs.
    function _market(uint256 id) private view returns (Market storage market) {
        market = markets[id];
        if (market.creator == address(0)) revert UnknownMarket(id);
    }

    /// @dev Require an unsettled market at or after its expiry.
    function _requireResolvable(Market storage market, uint256 id) private view {
        if (market.settled) revert MarketAlreadySettled(id);
        if (block.timestamp < market.expiresAt) revert MarketNotExpired(id);
    }

    /// @dev Solidity's enum decoder rejects out-of-range encodings; reject None here.
    function _requireOutcome(Outcome outcome) private pure {
        if (outcome == Outcome.None) revert InvalidOutcome();
    }

    /// @dev Callers check settlement eligibility. An empty winning pool always becomes Void.
    function _settle(Market storage market, uint256 id, Outcome outcome) private {
        if (
            (outcome == Outcome.Up && market.upPool == 0)
                || (outcome == Outcome.Down && market.downPool == 0)
        ) outcome = Outcome.Void;
        market.settled = true;
        market.outcome = outcome;
        emit MarketSettled(id, outcome, msg.sender);
    }

    /// @dev For winners, s + floor(s * losingPool / winningPool) equals
    /// floor(s * totalPool / winningPool). Multiplying two uint128-bounded values
    /// fits uint256 even when the sum of both pools would exceed uint128.
    function _claimable(Market storage market, uint256 id, address user) private view returns (uint256) {
        if (!market.settled) return 0;
        uint256 up = upStake[id][user];
        uint256 down = downStake[id][user];
        if (market.outcome == Outcome.Void) return up + down;
        if (market.outcome == Outcome.Up) {
            return up + (up * uint256(market.downPool)) / uint256(market.upPool);
        }
        if (market.outcome == Outcome.Down) {
            return down + (down * uint256(market.upPool)) / uint256(market.downPool);
        }
        return 0;
    }

    /// @dev No balance inspection or surplus recovery; a failed call rolls back the withdrawal.
    function _sendNative(address recipient, uint256 amount) private {
        (bool success,) = payable(recipient).call{value: amount}("");
        if (!success) revert NativeTransferFailed(recipient, amount);
    }
}
