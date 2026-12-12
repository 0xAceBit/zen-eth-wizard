// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";
import {Ownable2Step} from "@openzeppelin/contracts/access/Ownable2Step.sol";
import {Pausable} from "@openzeppelin/contracts/utils/Pausable.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import {IERC721} from "@openzeppelin/contracts/token/ERC721/IERC721.sol";
import {IERC165} from "@openzeppelin/contracts/utils/introspection/IERC165.sol";

/// @title NovynEventMarkets
/// @notice Native-zkLTC multiple-choice event markets for LitVM (chain ID 4441).
/// @dev Non-upgradeable; uses OpenZeppelin Contracts 5.6.1 and storage-based reentrancy protection.
/// Outcomes are decided off-chain by a trusted resolver snapshotted for each event.
/// Before closesAt, the snapshotted resolver or global agent must irreversibly lock staking
/// before proposing or resolver-settling an outcome; owner voiding needs no prior lock.
/// Settlement by any path also locks staking.
/// Public real-world results cannot be hidden: winning stakes can still front-run the lock
/// between the real-world event and inclusion of the lock transaction. Locking mitigates,
/// but does not eliminate, this window; scheduled closesAt remains the automatic cutoff.
/// Question, rules (including resolution criteria/source), and options are creator-written free text;
/// this contract does not verify their truth, meaning, or whether the event has happened.
/// Funds are accounted for exclusively through stored fees, bonds, and stakes, not the native balance.
contract NovynEventMarkets is Ownable2Step, Pausable, ReentrancyGuard {
    /// @notice Category encodings: Crypto=0, Politics=1, Sports=2, Entertainment=3, Other=4.
    enum Category { Crypto, Politics, Sports, Entertainment, Other }

    /// @notice Internal event data; pools remain fixed after settlement, including after claims.
    struct Event {
        address creator;
        uint8 category;
        uint64 closesAt;
        uint8 optionCount;
        bool settled;
        bool locked;
        uint8 outcome;
        uint8 proposed;
        address resolver;
        uint128 bond;
        bool bondClaimed;
        uint128 totalPool;
        string question;
        string rules;
        string[6] options;
        uint128[6] pools;
    }

    /// @notice Complete event view with arrays trimmed to optionCount.
    /// @dev Outcome/proposed: 0 unset, 1..optionCount winning index plus one, 255 void.
    struct EventView {
        address creator;
        uint8 category;
        uint64 closesAt;
        uint8 optionCount;
        bool settled;
        bool locked;
        uint8 outcome;
        uint8 proposed;
        address resolver;
        uint128 bond;
        bool bondClaimed;
        uint128 totalPool;
        string question;
        string rules;
        string[] options;
        uint128[] pools;
    }

    /// @notice Minimum individual stake in native zkLTC base units (18 decimals).
    uint256 public constant MIN_STAKE = 0.0001 ether;
    /// @notice Minimum number of distinct options.
    uint256 public constant MIN_OPTIONS = 2;
    /// @notice Maximum number of options; bounds every option/stake loop.
    uint256 public constant MAX_OPTIONS = 6;
    /// @notice Minimum time until scheduled staking close at creation.
    uint256 public constant MIN_DURATION = 1 hours;
    /// @notice Maximum time until scheduled staking close at creation.
    uint256 public constant MAX_DURATION = 730 days;
    /// @notice Time after closesAt at which anyone can void an unsettled event.
    uint256 public constant RESOLUTION_GRACE = 14 days;
    /// @notice Maximum creation fee in basis points of the deposit.
    uint256 public constant MAX_FEE_BPS = 2000;
    /// @notice Maximum creation deposit in native zkLTC base units.
    uint256 public constant MAX_CREATION_DEPOSIT = 100 ether;
    /// @notice Maximum byte length of the creator's question.
    uint256 public constant MAX_QUESTION_BYTES = 200;
    /// @notice Maximum byte length of the creator's resolution criteria and source.
    uint256 public constant MAX_RULES_BYTES = 400;
    /// @notice Maximum byte length of each creator-written option.
    uint256 public constant MAX_OPTION_BYTES = 48;
    /// @notice Refund outcome; zero is reserved for none/unset.
    uint8 public constant VOID = 255;

    mapping(uint256 => Event) private _events;
    mapping(uint256 => mapping(address => uint128[6])) private _stakes;
    /// @notice Number of events created; IDs start at one.
    uint256 public eventCount;
    /// @notice Creation fees awaiting permissionless withdrawal to feeRecipient.
    uint256 public accruedFees;
    /// @notice Exact payment required from a creator without the configured NFT.
    uint256 public creationDeposit = 0.05 ether;
    /// @notice Fee fraction of the creation deposit; the remainder is a creator bond.
    uint256 public creationFeeBps = 1000;
    /// @notice Destination of all currently accrued fees.
    address public feeRecipient;
    /// @notice Trusted resolver snapshotted by newly created events only.
    address public resolver;
    /// @notice Optional proposal and locking account; zero disables its proposals and locks.
    address public agent;
    /// @notice Account authorized to pause or unpause creation and staking only.
    address public pauser;
    /// @notice Optional ERC-721/access-pass gate; zero disables free creation.
    address public creatorNft;

    error ZeroAddress();
    error InvalidQuestion();
    error InvalidRules();
    error InvalidOptionCount(uint256 count);
    error InvalidOption(uint256 option);
    error DuplicateOption(uint256 first, uint256 second);
    error InvalidCategory(uint8 category);
    error InvalidClosesAt(uint64 closesAt);
    error IncorrectCreationValue(uint256 expected, uint256 actual);
    error UnknownEvent(uint256 id);
    error EventAlreadySettled(uint256 id);
    error EventNotSettled(uint256 id);
    error EventClosed(uint256 id);
    error EventNotClosed(uint256 id);
    error EventAlreadyLocked(uint256 id);
    error EventNotLocked(uint256 id);
    error InvalidOutcome(uint8 outcome, uint8 optionCount);
    error StakeTooSmall(uint256 amount);
    error StakeOverflow(uint256 amount, uint256 currentTotalPool);
    error UnauthorizedResolver(address caller);
    error UnauthorizedAgent(address caller);
    error UnauthorizedPauser(address caller);
    error NotCreator(uint256 id, address caller);
    error NoProposal(uint256 id);
    error ProposalMismatch(uint8 expected, uint8 actual);
    error GracePeriodNotElapsed(uint256 id);
    error NothingToClaim();
    error BondAlreadyClaimed(uint256 id);
    error InvalidCreationDeposit(uint256 amount);
    error InvalidFeeBps(uint256 bps);
    error InvalidCreatorNft(address nft);
    error NativeTransferFailed(address to, uint256 amount);
    error OwnershipRenunciationDisabled();

    event EventCreated(
        uint256 indexed id,
        address indexed creator,
        uint8 indexed category,
        uint64 closesAt,
        uint128 bond,
        uint256 fee,
        bool nftGated,
        address resolver,
        string question
    );
    event Staked(uint256 indexed id, address indexed user, uint8 option, uint256 amount);
    event EventLocked(uint256 indexed id, address indexed by);
    event OutcomeProposed(uint256 indexed id, address indexed agent, uint8 outcome);
    event EventSettled(uint256 indexed id, uint8 outcome, address indexed by);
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
    /// @param creatorNft_ Initial ERC-721 creation exemption, or zero to disable it.
    constructor(address initialOwner, address feeRecipient_, address resolver_, address creatorNft_)
        Ownable(initialOwner)
    {
        if (feeRecipient_ == address(0) || resolver_ == address(0)) revert ZeroAddress();
        _validateCreatorNft(creatorNft_);
        feeRecipient = feeRecipient_;
        resolver = resolver_;
        pauser = initialOwner;
        creatorNft = creatorNft_;
    }

    modifier onlyResolver(uint256 id) {
        if (msg.sender != _event(id).resolver) revert UnauthorizedResolver(msg.sender);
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

    /// @notice Create an event, paying the exact deposit unless exempt as an NFT holder.
    /// @param question Nonempty creator-written question, at most 200 bytes.
    /// @param rules Nonempty creator-written resolution criteria and source, at most 400 bytes.
    /// @param options Two to six distinct, nonempty creator-written options, at most 48 bytes each.
    /// @param category Category encoding from Crypto (0) through Other (4).
    /// @param closesAt Scheduled close between one hour and 730 days from now, inclusive.
    /// @return id Newly created event ID, starting at one.
    function createEvent(
        string calldata question,
        string calldata rules,
        string[] calldata options,
        uint8 category,
        uint64 closesAt
    ) external payable whenNotPaused returns (uint256 id) {
        _validateText(question, rules, options);
        if (category > uint8(Category.Other)) revert InvalidCategory(category);
        if (
            uint256(closesAt) < block.timestamp + MIN_DURATION
                || uint256(closesAt) > block.timestamp + MAX_DURATION
        ) revert InvalidClosesAt(closesAt);

        (uint256 requiredValue, bool nftGated) = quoteCreation(msg.sender);
        if (msg.value != requiredValue) revert IncorrectCreationValue(requiredValue, msg.value);
        uint256 fee = (requiredValue * creationFeeBps) / 10_000;
        accruedFees += fee;
        id = ++eventCount;
        Event storage market = _events[id];
        market.creator = msg.sender;
        market.category = category;
        market.closesAt = closesAt;
        market.optionCount = uint8(options.length);
        // The deposit cap ensures this narrowing conversion cannot truncate.
        market.bond = uint128(requiredValue - fee);
        market.resolver = resolver;
        market.question = question;
        market.rules = rules;
        for (uint256 i; i < options.length; ++i) {
            market.options[i] = options[i];
        }
        _emitEventCreated(market, id, fee, nftGated);
    }

    /// @notice Irreversibly close staking while unsettled, even before closesAt or while paused.
    /// @dev Only the snapshotted resolver or global agent may lock; repeated locks revert.
    /// Lock before early proposals or resolver settlement. Public results can still be used
    /// to front-run this transaction; a lock alone does not release the creator bond early.
    function lockEvent(uint256 id) external {
        Event storage market = _event(id);
        if (msg.sender != market.resolver && msg.sender != agent) revert UnauthorizedResolver(msg.sender);
        _requireUnsettled(market, id);
        if (market.locked) revert EventAlreadyLocked(id);
        market.locked = true;
        emit EventLocked(id, msg.sender);
    }

    /// @notice Stake before scheduled close, locking, and settlement; multiple options may be held.
    /// @param id Existing event ID.
    /// @param option Zero-based option index (not the one-based settlement outcome).
    function stake(uint256 id, uint8 option) external payable whenNotPaused {
        Event storage market = _event(id);
        _requireUnsettled(market, id);
        if (market.locked || block.timestamp >= market.closesAt) revert EventClosed(id);
        if (option >= market.optionCount) revert InvalidOption(option);
        if (msg.value < MIN_STAKE) revert StakeTooSmall(msg.value);
        if (msg.value > uint256(type(uint128).max) - uint256(market.totalPool)) revert StakeOverflow(msg.value, market.totalPool);
        uint128 amount = uint128(msg.value);
        // Each option pool and account stake is bounded by the checked aggregate totalPool.
        market.totalPool += amount;
        market.pools[option] += amount;
        _stakes[id][msg.sender][option] += amount;
        emit Staked(id, msg.sender, option, msg.value);
    }

    /// @notice Record or replace a proposal while unsettled; before closesAt, locking is required.
    /// @dev Proposals never settle or move funds. Outcome is 1..optionCount or VOID.
    function proposeOutcome(uint256 id, uint8 outcome) external onlyAgent {
        Event storage market = _event(id);
        _requireUnsettled(market, id);
        if (block.timestamp < market.closesAt && !market.locked) revert EventNotLocked(id);
        _requireOutcome(market, outcome);
        market.proposed = outcome;
        emit OutcomeProposed(id, msg.sender, outcome);
    }

    /// @notice The fixed trusted resolver approves the expected proposal, possibly settling early.
    /// @dev Requires locking before closesAt. The expected check protects against proposal replacement before execution.
    function approveOutcome(uint256 id, uint8 expected) external onlyResolver(id) {
        Event storage market = _event(id);
        _requireUnsettled(market, id);
        if (block.timestamp < market.closesAt && !market.locked) revert EventNotLocked(id);
        uint8 proposed = market.proposed;
        if (proposed == 0) revert NoProposal(id);
        if (expected != proposed) revert ProposalMismatch(expected, proposed);
        _settle(market, id, proposed);
    }

    /// @notice The fixed trusted resolver settles directly, possibly early, overriding any proposal.
    /// @dev Requires locking before closesAt; no prior lock is required at or after closesAt.
    /// @param outcome Winning zero-based option index plus one, or VOID (255).
    function resolveEvent(uint256 id, uint8 outcome) external onlyResolver(id) {
        Event storage market = _event(id);
        _requireUnsettled(market, id);
        if (block.timestamp < market.closesAt && !market.locked) revert EventNotLocked(id);
        _requireOutcome(market, outcome);
        _settle(market, id, outcome);
    }

    /// @notice Owner voids any unsettled event, including before closesAt and while paused.
    function voidEvent(uint256 id) external onlyOwner {
        Event storage market = _event(id);
        _requireUnsettled(market, id);
        _settle(market, id, VOID);
    }

    /// @notice Anyone may void an unsettled event at closesAt plus 14 days or later.
    function voidStale(uint256 id) external {
        Event storage market = _event(id);
        _requireUnsettled(market, id);
        if (block.timestamp < uint256(market.closesAt) + RESOLUTION_GRACE) {
            revert GracePeriodNotElapsed(id);
        }
        _settle(market, id, VOID);
    }

    /// @notice Pull all winnings, or all-option refunds if voided, even while paused.
    /// @dev All caller stakes are cleared before sending. Failed sends revert all effects.
    /// Rounding dust is permanently retained; event pools stay fixed after settlement.
    function claim(uint256 id) external nonReentrant {
        Event storage market = _event(id);
        if (!market.settled) revert EventNotSettled(id);
        uint256 amount = _claimable(market, id, msg.sender);
        if (amount == 0) revert NothingToClaim();
        for (uint256 i; i < market.optionCount; ++i) {
            delete _stakes[id][msg.sender][i];
        }
        emit Claimed(id, msg.sender, amount);
        _sendNative(msg.sender, amount);
    }

    /// @notice Reclaim your bond at scheduled close or immediately after any settlement.
    /// @dev Does not require settlement after closesAt and is never blocked by pausing.
    function claimBond(uint256 id) external nonReentrant {
        Event storage market = _event(id);
        if (msg.sender != market.creator) revert NotCreator(id, msg.sender);
        if (market.bondClaimed) revert BondAlreadyClaimed(id);
        if (block.timestamp < market.closesAt && !market.settled) revert EventNotClosed(id);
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

    /// @notice Return complete event data with optionCount-length options and pools; unknown IDs revert.
    function getEvent(uint256 id) external view returns (EventView memory result) {
        Event storage market = _event(id);
        result.creator = market.creator;
        result.category = market.category;
        result.closesAt = market.closesAt;
        result.optionCount = market.optionCount;
        result.settled = market.settled;
        result.locked = market.locked;
        result.outcome = market.outcome;
        result.proposed = market.proposed;
        result.resolver = market.resolver;
        result.bond = market.bond;
        result.bondClaimed = market.bondClaimed;
        result.totalPool = market.totalPool;
        result.question = market.question;
        result.rules = market.rules;
        result.options = new string[](market.optionCount);
        result.pools = new uint128[](market.optionCount);
        for (uint256 i; i < market.optionCount; ++i) {
            result.options[i] = market.options[i];
            result.pools[i] = market.pools[i];
        }
    }

    /// @notice Return remaining stakes in zero-based option order; unknown IDs revert.
    function stakesOf(uint256 id, address user) external view returns (uint128[] memory result) {
        Event storage market = _event(id);
        result = new uint128[](market.optionCount);
        for (uint256 i; i < market.optionCount; ++i) {
            result[i] = _stakes[id][user][i];
        }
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

    /// @notice Return remaining payout; zero before settlement or after claiming, excluding bonds.
    /// @dev Unknown IDs revert.
    function claimable(uint256 id, address user) external view returns (uint256) {
        Event storage market = _event(id);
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

    /// @notice Set the nonzero resolver for future events only; existing snapshots stay fixed.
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
    /// @dev Nonzero addresses must advertise ERC-721 (0x80ac58cd) via ERC-165.
    function setCreatorNft(address nft) external onlyOwner {
        _validateCreatorNft(nft);
        emit CreatorNftUpdated(creatorNft, nft);
        creatorNft = nft;
    }

    /// @notice Pause event creation and staking only; callable by the configured pauser.
    function pause() external onlyPauser {
        _pause();
    }

    /// @notice Resume event creation and staking; callable by the configured pauser.
    function unpause() external onlyPauser {
        _unpause();
    }

    /// @notice Ownership renunciation is disabled; use the inherited two-step transfer instead.
    function renounceOwnership() public override onlyOwner {
        revert OwnershipRenunciationDisabled();
    }

    /// @dev Resolve a known event reference, rejecting zero and never-created IDs.
    function _event(uint256 id) private view returns (Event storage market) {
        market = _events[id];
        if (market.creator == address(0)) revert UnknownEvent(id);
    }

    /// @dev No time restriction: early proposals and settlement are intentional.
    function _requireUnsettled(Event storage market, uint256 id) private view {
        if (market.settled) revert EventAlreadySettled(id);
    }

    /// @dev Reject none/unset and all encodings other than a valid winner or VOID.
    function _requireOutcome(Event storage market, uint8 outcome) private view {
        if (outcome != VOID && (outcome == 0 || outcome > market.optionCount)) revert InvalidOutcome(outcome, market.optionCount);
    }

    /// @dev Callers check eligibility and outcome validity. An empty winning pool becomes VOID.
    function _settle(Event storage market, uint256 id, uint8 outcome) private {
        if (outcome != VOID && market.pools[outcome - 1] == 0) outcome = VOID;
        if (!market.locked) {
            market.locked = true;
            emit EventLocked(id, msg.sender);
        }
        market.settled = true;
        market.outcome = outcome;
        emit EventSettled(id, outcome, msg.sender);
    }

    /// @dev Both stake and totalPool are uint128-bounded, so their product fits uint256.
    /// Division rounds down; a non-VOID settled winner always has a nonzero pool.
    function _claimable(Event storage market, uint256 id, address user) private view returns (uint256) {
        if (!market.settled) return 0;
        if (market.outcome == VOID) {
            uint256 amount;
            for (uint256 i; i < market.optionCount; ++i) {
                amount += _stakes[id][user][i];
            }
            return amount;
        }
        uint256 winningOption = uint256(market.outcome) - 1;
        uint256 userStake = _stakes[id][user][winningOption];
        return (userStake * uint256(market.totalPool)) / uint256(market.pools[winningOption]);
    }

    /// @dev Validate all creator-written text before copying it; both nested loops are bounded by six.
    function _validateText(string calldata question, string calldata rules, string[] calldata options)
        private pure
    {
        if (bytes(question).length == 0 || bytes(question).length > MAX_QUESTION_BYTES) revert InvalidQuestion();
        if (bytes(rules).length == 0 || bytes(rules).length > MAX_RULES_BYTES) revert InvalidRules();
        uint256 count = options.length;
        if (count < MIN_OPTIONS || count > MAX_OPTIONS) revert InvalidOptionCount(count);
        bytes32[6] memory hashes;
        for (uint256 i; i < count; ++i) {
            if (bytes(options[i]).length == 0 || bytes(options[i]).length > MAX_OPTION_BYTES) {
                revert InvalidOption(i);
            }
            bytes32 optionHash = keccak256(bytes(options[i]));
            for (uint256 j; j < i; ++j) {
                if (optionHash == hashes[j]) revert DuplicateOption(j, i);
            }
            hashes[i] = optionHash;
        }
    }

    /// @dev Shared constructor/setter validation, matching NovynMarkets' ERC-721 interface check.
    function _validateCreatorNft(address nft) private view {
        if (nft != address(0)) {
            if (nft.code.length == 0) revert InvalidCreatorNft(nft);
            try IERC165(nft).supportsInterface(type(IERC721).interfaceId) returns (bool supported) {
                if (!supported) revert InvalidCreatorNft(nft);
            } catch {
                revert InvalidCreatorNft(nft);
            }
        }
    }

    /// @dev Keep event emission separate from dynamic-calldata creation arguments.
    function _emitEventCreated(Event storage market, uint256 id, uint256 fee, bool nftGated) private {
        emit EventCreated(
            id, market.creator, market.category, market.closesAt, market.bond,
            fee, nftGated, market.resolver, market.question
        );
    }

    /// @dev No balance inspection or surplus recovery; a failed call rolls back the withdrawal.
    function _sendNative(address recipient, uint256 amount) private {
        (bool success,) = payable(recipient).call{value: amount}("");
        if (!success) revert NativeTransferFailed(recipient, amount);
    }
}
