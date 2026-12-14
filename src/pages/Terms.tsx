import LegalLayout, { LegalSection } from '../components/LegalLayout';

export default function Terms() {
  return (
    <LegalLayout title="Terms of Service" updated="December 12, 2026">
      <LegalSection title="1. Agreement">
        <p>By using Novyn you agree to these terms. If you do not agree, do not use the app. Novyn is an interface to smart contracts on the LitVM LiteForge testnet. It is provided by its operators for testing and evaluation.</p>
      </LegalSection>

      <LegalSection title="2. Testnet only">
        <p>Novyn currently runs on a test network. Testnet zkLTC has no monetary value, the network can be reset or change at any time, and balances, markets and positions may be lost. Do not rely on Novyn for anything that matters financially.</p>
      </LegalSection>

      <LegalSection title="3. No advice">
        <p>Nothing in the app is financial, investment, legal or tax advice. Markets show crowd stakes, not recommendations. You are responsible for your own decisions.</p>
      </LegalSection>

      <LegalSection title="4. Your wallet and your responsibility">
        <p>The app is non-custodial. You control your wallet, keys and approvals. Transactions on a blockchain are final and cannot be reversed by us. You are responsible for checking every transaction before you sign it and for any network fees.</p>
      </LegalSection>

      <LegalSection title="5. How markets work and how they are settled">
        <p>Price markets ask whether an asset will be at or above a strike price at expiry. Event markets ask a multiple-choice question written by the creator. Winners share the pool of stakes pro-rata. Outcomes are decided by a trusted resolver (an agent may propose a result and the resolver approves it), not by an automatic price feed, so the result can be wrong, late or disputed, and you accept that risk.</p>
        <p>Event markets may be closed early once the event has happened. Because real-world results are public, there can be a short gap in which someone stakes on a result that is already known. If a market is not settled within 14 days after it closes, anyone can void it and stakes are refunded. The contract owner can also void a market. Rounding can leave tiny amounts of dust in the contract.</p>
      </LegalSection>

      <LegalSection title="6. Creating markets">
        <p>Anyone may create a market by paying the creation deposit unless their wallet has free-creation access. Part of the deposit is a non-refundable creation fee, and the rest is a bond you can reclaim after the market closes. Fees and deposits can be changed by the contract owner for future markets.</p>
        <p>You are solely responsible for what you create. The question, options and rules of an event are free text written by the creator and are not reviewed in advance. Do not create markets that are unlawful, defamatory, hateful, harassing, that target private individuals, that encourage violence or harm, or that infringe the rights of others. We may remove markets from the interface and the contract owner may void them. Do not create markets on events you can influence or on information you are not allowed to use.</p>
      </LegalSection>

      <LegalSection title="6A. AI content, the agent and market data">
        <p>Market notes, sentiment scores, drafts and scorecards are generated automatically from public data, onchain activity and AI models. They can be wrong, late or incomplete, and they are informational only. Do not rely on them for decisions. An AI agent may post a proposed outcome onchain, but only the resolver can settle a market, and a settlement can still be mistaken.</p>
        <p>The scorecard is based on a small number of testnet markets and the forecasts saved while they were open. Past accuracy does not predict future accuracy.</p>
      </LegalSection>

      <LegalSection title="6B. Public API and widgets">
        <p>You may use the public API and widgets for lawful purposes, within the published rate limits, and without trying to overload or bypass them. Please credit "Data from Novyn". Data is provided as is, may change or stop at any time, and is not financial advice. We may block abusive use.</p>
      </LegalSection>

      <LegalSection title="7. Eligibility and local laws">
        <p>You must be of legal age where you live and you are responsible for following the laws that apply to you. Prediction markets and similar products are restricted or prohibited in some places. Do not use Novyn if it is not permitted for you, if you are subject to sanctions, or if you are in a restricted jurisdiction.</p>
      </LegalSection>

      <LegalSection title="8. Risks">
        <p>Smart contracts can contain bugs even after review, and a review is not a guarantee. Networks, RPC providers, wallets and websites can fail or be attacked. Resolvers and owners hold privileged powers described in the contracts. You use Novyn at your own risk.</p>
      </LegalSection>

      <LegalSection title="9. No warranty">
        <p>The app is provided "as is" and "as available" without warranties of any kind, including accuracy, availability, security or fitness for a particular purpose.</p>
      </LegalSection>

      <LegalSection title="10. Limitation of liability">
        <p>To the fullest extent allowed by law, the operators and contributors of Novyn are not liable for any loss of funds, profits, data or opportunity, or for indirect or consequential damages, arising from your use of the app or the contracts.</p>
      </LegalSection>

      <LegalSection title="11. Changes and contact">
        <p>We may change the app or these terms at any time. The date at the top shows the latest version, and continued use means you accept it. Questions can go to the team through the social links in the footer.</p>
      </LegalSection>
    </LegalLayout>
  );
}
