import LegalLayout, { LegalSection } from '../components/LegalLayout';

export default function Privacy() {
  return (
    <LegalLayout title="Privacy Policy" updated="December 12, 2026">
      <LegalSection title="Summary">
        <p>Novyn is a non-custodial prediction market app running on the LitVM LiteForge testnet. We do not ask you to create an account, and we do not collect your name, email or any ID. Most of what the app knows about you comes from your own wallet and from the public blockchain.</p>
      </LegalSection>

      <LegalSection title="What the app handles">
        <p><span className="text-white">Wallet address and balance.</span> When you connect a wallet, the app reads your public address and your zkLTC balance so it can show them and check what you can do. The app never sees your private keys or seed phrase, and it cannot move your funds without your approval in your wallet.</p>
        <p><span className="text-white">Onchain activity.</span> Markets you create, stakes, claims and refunds are transactions on a public blockchain. They are visible to everyone, permanent, and cannot be deleted by us or by you. Anything you write into a market or event (question, options, rules) is public in the same way.</p>
        <p><span className="text-white">Data saved in your browser.</span> The app stores a few items in your browser's local storage on your device only: positions you placed (so the Portfolio page can list them) and a flag that remembers whether your wallet has already been asked to update its LitVM network settings. You can clear this at any time in your browser settings.</p>
      </LegalSection>

      <LegalSection title="Third parties that see technical data">
        <p>Using the app involves services run by others, which may receive technical data such as your IP address and browser details under their own policies:</p>
        <ul className="list-disc pl-5 space-y-1">
          <li>Your wallet provider (for example MetaMask, Coinbase Wallet or Trust Wallet).</li>
          <li>The LitVM RPC, explorer and faucet, operated by Zeeve, which receive the requests the app and your wallet make to the network.</li>
          <li>Our hosting provider, which serves the website and may keep standard server logs.</li>
          <li>Google Fonts, which serves the typefaces used by the site.</li>
          <li>An AI provider, which receives public market details and public news headlines to write market notes and draft outcomes. It does not receive wallet addresses or personal data.</li>
          <li>A cache and database service (Upstash Redis) that stores market snapshots, AI notes, scorecard records and short-lived rate-limit counters, which are keyed by IP address and expire within minutes.</li>
          <li>Public data sources used for market notes and the Sentiment Index: Coinbase and Kraken (prices), alternative.me (Fear and Greed Index) and Google News (headlines). These requests are made by our servers, not by your browser.</li>
          <li>Links you follow to social platforms such as X, Discord or GitHub.</li>
        </ul>
        <p>We do not sell personal data and we do not run advertising trackers.</p>
      </LegalSection>

      <LegalSection title="Public API and widgets">
        <p>Novyn offers a read-only public API and embeddable widgets that serve public market data. Requests to them may be logged by our hosting provider, including IP address and the site embedding a widget, and are rate limited. They contain no wallet or account data.</p>
      </LegalSection>

      <LegalSection title="Analytics and cookies">
        <p>The app does not set tracking cookies. If we add privacy-respecting analytics in the future, we will update this page first.</p>
      </LegalSection>

      <LegalSection title="Your choices">
        <p>You can disconnect your wallet at any time, revoke the site's access in your wallet settings, and clear saved browser data. Because blockchain data is public and permanent, we cannot remove onchain records.</p>
      </LegalSection>

      <LegalSection title="Children">
        <p>Novyn is not intended for anyone under 18, and you must be old enough to enter binding agreements where you live.</p>
      </LegalSection>

      <LegalSection title="Changes">
        <p>We may update this policy as the app changes. The date at the top shows when it was last updated. Continued use after a change means you accept the updated policy.</p>
      </LegalSection>
    </LegalLayout>
  );
}
