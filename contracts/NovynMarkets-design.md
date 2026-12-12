# NovynMarkets: Design Doc

## 1. Metadata

- Status: Draft (awaiting your confirmation)
- Target chain: LitVM Liteforge Testnet (chain ID 4441, native coin zkLTC, 18 decimals)
- Language / toolchain: Solidity 0.8.28, Foundry, EVM target `cancun`, OpenZeppelin 5.6.1
- Deploy: you deploy it yourself to LitVM from your own wallet (the built-in deploy tool does not cover LitVM)
- Reviews: [ ] Design  [ ] Security (thorough review + Slither + Foundry tests before deploy)

## 2. Action Items (living)

_Empty. Filled after each review round._

## 3. Goals / Non-Goals

Goals
- Anyone holding the configured NFT, or paying the creation deposit in zkLTC, can create a price market onchain.
- Markets take UP/DOWN stakes in native zkLTC and pay winners pro-rata after resolution.
- Outcomes are proposed by an agent and approved by a trusted resolver.
- Deposit, fee percentage, NFT address, fee recipient, resolver, agent are adjustable by the owner later.
- No user funds can be locked by an absent or hostile admin.

Non-Goals
- No price oracle: the resolver decides the outcome (stated trust assumption).
- No upgradeability (new version = new deployment; old one keeps paying out).
- No per-stake protocol fee, no ERC-20 stakes, no cross-chain.

## 4. Requirements

Functional
- F1 `createMarket(asset, strikePrice, expiresAt)`: NFT holder pays nothing; everyone else sends exactly `creationDeposit`.
- F2 Deposit split: `creationFeeBps` (default 10%) of the deposit is fee, the rest is the creator's refundable bond (default 0.05 zkLTC: 0.005 fee, 0.045 bond).
- F3 Creator reclaims the bond any time after the market expires (or immediately if the market is voided).
- F4 `stake(id, side)` payable, UP or DOWN, only before expiry.
- F5 Settlement: agent proposes, resolver approves (or resolver decides directly) after expiry.
- F6 `claim(id)`: winners get stake x total pool / winning pool; voided markets refund every stake.
- F7 Stuck-market exit: if unresolved 14 days after expiry, anyone can void it so everyone is refunded.

Security (testable)
- S1 Contract balance always >= all unclaimed stakes + unclaimed bonds + accrued fees.
- S2 A market settles at most once; a stake, bond or fee is paid out at most once.
- S3 Pausing never blocks `claim`, `claimBond`, `withdrawFees` or voiding.
- S4 Only the resolver can settle; the agent can only propose; the agent can never move funds.
- S5 Changing deposit or fee never changes the bond of an existing market.

## 5. Actors

| Actor | Trust | Can do |
| --- | --- | --- |
| Owner (deployer at start, two-step transfer) | Trusted | Set deposit, fee bps (capped 20%), fee recipient, resolver, agent, pauser, NFT address; void any unsettled market |
| Resolver (an address, can be a multisig) | Trusted; fixed per market at creation | Settle only markets that snapshot this resolver after expiry; approve the agent's proposal; owner changes apply only to future markets |
| Agent (an address, optional) | Semi-trusted | Propose an outcome after expiry; nothing else |
| Pauser (deployer at start) | Trusted | Pause / unpause creation and staking only |
| Creator | Untrusted | Create a market, reclaim own bond |
| Staker | Untrusted | Stake, claim |
| Anyone | Untrusted | Void a stale market, withdraw accrued fees to the fee recipient |

## 6. Language / Runtime

Solidity 0.8.28 (checked arithmetic). Built on OpenZeppelin `Ownable2Step`, `Pausable`, `ReentrancyGuard`, `IERC721`, `IERC165`. `ReentrancyGuard` (storage based) is used instead of the transient version so the contract does not depend on LitVM supporting transient storage opcodes.

## 7. Transaction & Execution Model

All state changes are atomic. External calls: zkLTC sends in `claim`, `claimBond`, `withdrawFees` (all `nonReentrant`, state zeroed before the send), and the read-only NFT `balanceOf` call (low-level `staticcall` capped at 30,000 gas; only successful returns of at least 32 bytes are decoded, otherwise treated as "not a holder").

## 8. Chain Standards & Interfaces

ERC-721 `balanceOf` for the gate (the NFT address is validated with ERC-165 `supportsInterface(0x80ac58cd)` when set). Stakes are native zkLTC via `msg.value`. No EVM role mapping needed.

## 9. Architecture & Flow of Funds

```mermaid
flowchart LR
  C[Creator] -- deposit --> M[NovynMarkets]
  M -- fee accrues --> F[Fee recipient]
  S[Stakers] -- stake --> M
  A[Agent] -. proposes .-> M
  R[Resolver] -- approves / settles --> M
  M -- payout / refund --> S
  M -- bond back after expiry --> C
```

| Step | Who moves what | Invariant |
| --- | --- | --- |
| Create (non-holder) | Creator sends exactly `creationDeposit` | fee -> `accruedFees`, remainder -> market `bond` |
| Create (holder) | Nothing sent | `msg.value == 0` required |
| Stake | Staker sends >= 0.0001 zkLTC | pool and per-user stake increase by `msg.value` |
| Settle | No funds move | pools frozen; winning pool 0 means Void |
| Claim | Contract pays staker | user stakes zeroed first; payout <= pool share |
| Claim bond | Contract pays creator | `bond` zeroed first |
| Withdraw fees | Contract pays fee recipient | `accruedFees` zeroed first |

Resting invariant: balance = unclaimed stakes + unclaimed bonds + accrued fees (+ rounding dust, which stays in the contract and is never owed to anyone).

## 10. Contract Design

Roles: owner (`Ownable2Step`), `resolver`, `agent`, `pauser` (single addresses, owner-settable). The global `resolver` applies only to future markets; settlement authorization uses each market's creation-time snapshot.

Constants: `MIN_STAKE` 0.0001 zkLTC; `MIN_DURATION` 1 hour; `MAX_DURATION` 365 days; `RESOLUTION_GRACE` 14 days; `MAX_FEE_BPS` 2000; `MAX_CREATION_DEPOSIT` 100 zkLTC.

Defaults at deploy: `creationDeposit` 0.05 zkLTC, `creationFeeBps` 1000, `pauser` = owner, `agent` and `creatorNft` unset.

Storage
- `Market { address creator; bytes32 asset; uint64 strikePrice (USD, 8 decimals); uint64 expiresAt; uint128 bond; address resolver; bool bondClaimed; bool settled; Outcome outcome; Outcome proposed; uint128 upPool; uint128 downPool; }`
- `Market.resolver` snapshots the global `resolver` at creation and never changes; it packs with the settlement flags and outcomes. `getMarket` returns this address and `MarketCreated` emits it.
- `mapping(uint256 => Market) markets`, `mapping(uint256 => mapping(address => uint128)) upStake, downStake`, `uint256 marketCount`, `uint256 accruedFees`.
- Config: `creationDeposit`, `creationFeeBps`, `feeRecipient`, `resolver`, `agent`, `pauser`, `creatorNft`.
- `enum Outcome { None, Up, Down, Void }`

Writes

| Function | Caller | Effect | Reverts when |
| --- | --- | --- | --- |
| `createMarket(asset, strike, expiresAt)` payable | anyone | New market; gate check; fee/bond split | paused; asset 0; strike 0; duration outside 1h-365d; holder sends value; non-holder value != deposit |
| `stake(id, side)` payable | anyone | Adds to pool and user stake | paused; unknown id; settled; at/after expiry; value < MIN_STAKE |
| `proposeOutcome(id, outcome)` | agent | Records proposal (Up/Down/Void), replaceable | not agent; before expiry; settled |
| `approveOutcome(id, expected)` | market's snapshotted resolver | Settles with the proposal | not market resolver; no proposal; `expected` != proposal; before expiry; settled |
| `resolveMarket(id, outcome)` | market's snapshotted resolver | Settles directly (overrides any proposal) | not market resolver; before expiry; settled; outcome None |
| `voidMarket(id)` | owner | Settles as Void at any time | not owner; settled |
| `voidStale(id)` | anyone | Settles as Void | settled; before expiry + 14 days |
| `claim(id)` | staker | Pays winnings or refund once | not settled; nothing owed |
| `claimBond(id)` | creator | Returns bond once | not creator; before expiry and not voided; already claimed; zero bond |
| `withdrawFees()` | anyone | Pays `accruedFees` to `feeRecipient` | nothing accrued; send fails |
| Owner setters, `pause`/`unpause` | owner / pauser | Config updates | zero address where required; fee > cap; deposit 0 or > cap; NFT fails ERC-165 check |

Settlement rule: an Up or Down result with an empty winning pool is stored as Void so everyone is refunded.

Views: `getMarket`, `stakesOf(id, user)`, `quoteCreation(user)` (returns required value and whether the user holds the NFT), `claimable(id, user)`.

Events: `MarketCreated(id, creator, asset, strike, expiresAt, bond, fee, nftGated, resolver)`, `Staked(id, user, side, amount)`, `OutcomeProposed(id, agent, outcome)`, `MarketSettled(id, outcome, by)`, `Claimed(id, user, amount)`, `BondClaimed(id, creator, amount)`, `FeesWithdrawn(to, amount)`, one event per config setter.

## 11. Deployment & Initialization

Constructor `(initialOwner, feeRecipient, resolver)`, all non-zero. You deploy from your own wallet with your key in an env var. No proxy, no CREATE2 requirement. After deploy the owner can set the agent, the NFT address and a separate pauser.

## 12. Upgradeability

None. Migration = deploy a new contract and point the app at it; the old contract keeps working for claims and bond returns.

## 13. Security Considerations

| Vulnerability | Applicable | Mitigation |
| --- | --- | --- |
| Reentrancy | Yes (three native sends) | CEI plus `nonReentrant` |
| Access control | Yes | Per-role modifiers; agent cannot settle |
| Overflow | No | Solidity 0.8 checked; no `unchecked` blocks |
| Unchecked call | Yes | Revert if the native send fails |
| Token oddities | No | Native coin only |
| Signature replay | No | No signatures |
| Front-running | Low | Stakes close at expiry; resolution is off-chain; no price is read onchain |
| Oracle manipulation | N/A | No oracle (resolver trust, see threat table) |
| DoS | Yes | No loops; fees pulled, not pushed; NFT balance staticcall capped at 30,000 gas, with success and return-length checks before decoding |
| Timestamp | Yes | Used for expiry only; seconds-level drift is acceptable |
| Centralization | Yes | Two-step owner, role separation, funds always exit via void or stale-void |
| Forced ETH (selfdestruct) | Yes | Accounting uses stored values, never `address(this).balance` |
| Spam markets | Yes | Non-holders pay a deposit; owner can void; frontend lists only active markets |

## 14. Trust Model & Threat Analysis

| Actor | Worst case if compromised | Mitigation / detection |
| --- | --- | --- |
| Resolver | Settles a market wrongly, redirecting that market's pool | Fixed per market at creation; global resolver changes affect only future markets; multisig recommended; `MarketSettled` event; agent proposal gives a public paper trail; a lost key requires owner void or permissionless stale-void refunds at expiry + 14 days |
| Agent | Spams wrong proposals | Cannot settle; resolver must approve a named `expected` outcome |
| Owner | Changes deposit/fee/addresses; voids markets (refunds, not theft) | Two-step transfer; fee capped at 20%; settings never touch existing bonds or stakes; no function takes stakes |
| Pauser | Stops new markets and stakes | Never blocks claims, refunds or bonds |
| Fee recipient | Receives fees only | Cannot touch stakes or bonds |

## 15. Failure Scenarios

- Resolver key lost: the market's resolver cannot be replaced; the owner can void immediately, or anyone can stale-void at expiry + 14 days, refunding every stake.
- Nobody staked the winning side: market stored as Void, all refunded.
- NFT contract broken or malicious: the gate treats the caller as a non-holder and they can still pay the deposit.
- Fee recipient reverts on receive: `withdrawFees` fails, nothing else is affected, owner changes the recipient.

## 16. Priorities & Tradeoffs

| Decision | Rationale | Rejected |
| --- | --- | --- |
| One contract holds all markets | Simpler, cheaper, easier to review | A contract per market (higher gas, more attack surface) |
| Resolver + agent, no oracle | No trusted price feed exists on LitVM testnet | Oracle-based resolution (nothing to read) |
| Stake closes at expiry | Prevents last-second betting on a known price | Allowing stakes until resolution |
| Pull fees | One bad recipient cannot block market creation | Pushing the fee during `createMarket` |
| Not upgradeable | Smaller trust surface | UUPS proxy |

## 17. Assumptions to confirm

1. NFT holders create markets without a deposit (no fee, no bond). Non-holders pay the deposit.
2. "10% fee" means 10% of the 0.05 zkLTC deposit (0.005 zkLTC); the other 0.045 zkLTC is the refundable bond.
3. Strike prices are USD with 8 decimals; UP wins if the price at expiry is at or above the strike, as decided by the resolver.

## 18. Testing Strategy

Foundry unit tests for every function and revert path, fuzzing for payout math and the balance invariant (S1), invariant test that the contract always covers what it owes, tests for NFT gate on/off, broken NFT contract, fee changes mid-flight, stale-void. Static analysis with Slither. Run with `forge test`.

## 19. Third-party libraries

OpenZeppelin Contracts 5.6.1 (already a dependency; widely audited): `Ownable2Step`, `Pausable`, `ReentrancyGuard`, `IERC721`, `IERC165`.

## 20. Monitoring

Watch `MarketSettled` (who settled and how), `OutcomeProposed`, and all config-change events.

## 21. Worked example

Alice (no NFT) sends 0.05 zkLTC to create "BTC above $120,000 in 18 days". 0.005 goes to fees, 0.045 is her bond. Bob stakes 1 UP, Carol 1 DOWN. After expiry the agent proposes UP, the resolver approves UP. Bob claims 2 zkLTC. Alice reclaims 0.045 at any time after expiry.
