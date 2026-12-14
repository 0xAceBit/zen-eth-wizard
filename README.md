# Novyn

Prediction markets on the LitVM LiteForge testnet. Anyone can create a market on whether a crypto asset will be at or above a price when it expires, and stake native `zkLTC` on UP or DOWN. Winners split the pool.

## What you can do

- Connect an EVM wallet and switch to LitVM LiteForge in one click.
- Browse live markets and filter them by asset (BTC, ETH, SOL, LTC).
- Create a market: pick an asset, a strike price in USD and an expiry date.
  - Wallets with free-creation access (an access NFT, or an approved wallet) pay nothing but network gas.
  - Everyone else pays a 0.05 zkLTC deposit. 10% is a creation fee and the rest is a bond you can reclaim after the market expires. The amounts can be changed by the contract owner.
- Create event markets on anything with a clear answer: politics, crypto, sports, entertainment. Add 2 to 6 options, a closing date and the rules for how the result is decided. Creation costs the same as price markets.
- Stake zkLTC on UP or DOWN before a market expires, or on one option of an event market.
- Claim winnings (or a refund if a market is voided) once it is settled.
- Reclaim your creation bond from the market page after it expires.

Markets and events are settled by a trusted resolver. An agent can propose the result after expiry and the resolver approves it. If nobody settles a market within 14 days of expiry, anyone can void it and every stake is refunded.

## Pages

- `/` Landing page with the trending live markets
- `/markets` All markets with asset filters
- `/markets/:id` Market details, staking, claims and bond refunds
- `/create` Create a price market
- `/events` Event markets with category filters
- `/events/:id` Event details, staking, claims and bond refunds
- `/create-event` Create an event market
- `/portfolio` Wallet balance and locally saved positions

## Tech stack

- React 18, TypeScript, Vite
- Tailwind CSS, Framer Motion, Lucide icons, Recharts
- ethers v6 for wallet and contract access
- Solidity (Foundry, OpenZeppelin) for the market contract in `contracts/`

## Development

### Prerequisites

- Node.js 18 or newer (or Bun)
- A browser wallet such as MetaMask, Rabby, Rainbow or Coinbase Wallet
- Test zkLTC from the faucet: https://faucet.testnet.liteforge.zeeve.net/

### Install

```bash
npm install
```

### Environment variables

Create a `.env` file in the project root (it is git-ignored).

| Variable | Purpose |
| --- | --- |
| `VITE_MARKETS_ADDRESS` | Address of the deployed market contract on LitVM. Without it the app shows demo markets only and market creation is switched off. |
| `VITE_EVENTS_ADDRESS` | Address of the deployed event market contract on LitVM. Without it the Events pages show a coming-soon message. |
| `VITE_SITE_URL` | Optional. Public site URL used for the social share image. On Vercel it is filled in automatically from the production domain. |

### Run, build, preview

```bash
npm run dev
npm run build
npm run preview
```

## Network

- Network: LitVM LiteForge Testnet
- Chain ID: `4441`
- Currency: `zkLTC`
- RPC: `https://rpc.testnet.liteforge.zeeve.net`
- Explorer: `https://explorer.testnet.liteforge.zeeve.net`
- Faucet: `https://faucet.testnet.liteforge.zeeve.net/`
- Official reference: https://docs.litvm.com/get-started-on-testnet/network-configuration

The app asks wallets to add or update LitVM with these details. Wallets that already have LitVM saved with an older RPC will show an update prompt that the user has to approve.

## Smart contract

The contract source and its design notes are in `contracts/`. It is built and tested with Foundry and OpenZeppelin, and deployed to LitVM from your own wallet. After deploying, set its address as `VITE_MARKETS_ADDRESS` in `.env` and in your hosting provider's environment settings.

An event can be settled early, once the event has happened, so the resolver or agent first closes staking and then settles it. Staking otherwise closes at the creator's closing date. Because real-world results are public, someone could still stake on a known result in the short gap before staking is closed, so only create and trust events with that in mind.

Contract owner settings include the creation deposit, the fee percentage, the fee recipient, the resolver, the agent and the access NFT or access pass used for free creation.

## Deploying the site

The repo includes `vercel.json`, which sends every path to `index.html` so direct links and page refreshes work on Vercel. Set `VITE_MARKETS_ADDRESS` in the project's environment variables before building.

## Notes

- The Portfolio page only lists positions saved in the browser on this device. Onchain stakes are shown on each market page.
- Prices shown next to markets are reference values. There is no onchain price feed, so the resolver decides each outcome.
- This is testnet software. Review and audit the contract independently before using it with real funds.

## Market intelligence

Novyn also works as a data layer for prediction markets on LitVM:

- Live implied odds, a payout simulator and pool history charts on every market and event.
- A transparent Sentiment Index (0 to 100) with its weights shown, and an AI market note for each market.
- An AI agent that drafts outcomes for closed markets and can post a proposal onchain. Only the resolver can settle.
- A public accuracy scorecard at `/scorecard` and cross-market analytics at `/intelligence`.
- A free read-only API at `/api/v1/*` (docs and live examples at `/developers`) and embeddable widgets (`/embed.js`).
- A resolver console at `/resolve`, shown only to the resolver wallets.

### Extra environment variables (set in Vercel, never `VITE_`)

| Name | Purpose |
| --- | --- |
| `AI_BASE_URL`, `AI_API_KEY`, `AI_MODEL` | Any OpenAI-compatible AI provider, for market notes and event drafts |
| `AI_DAILY_CALLS` | Optional daily cap on AI calls (default 300) |
| `KV_REST_API_URL`, `KV_REST_API_TOKEN` | Upstash Redis (added by the Vercel integration), for the cache, history index, snapshots and scorecard |
| `CRON_SECRET` | Protects the background routes; also set as a GitHub repository secret |
| `AGENT_PRIVATE_KEY` | A dedicated wallet that can only propose outcomes. Keep it nearly empty |
| `LITVM_RPC_URL` | Optional RPC override for the server |

GitHub repository secrets `SITE_URL` and `CRON_SECRET` power `docs/agent-cron.workflow.yml` (copy it to `.github/workflows/` to enable the schedule).

To check your setup, run `curl -H "Authorization: Bearer $CRON_SECRET" https://YOUR-SITE/api/admin/status`. It reports what is configured and working, never the values.

### Tests

`bun test tests` runs the odds, history, sentiment and scoring tests.
