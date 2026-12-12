import { useState } from 'react';
import { Copy, ExternalLink, X } from 'lucide-react';
import { useWallet } from '../contexts/WalletContext';
import { isMobileBrowser, walletDeepLinks } from '../lib/wallet';
import { showToast } from './Toaster';

/** Shown when no wallet is injected: on phones it opens the page inside a wallet app, on desktop it links installs. */
export default function WalletPicker() {
  const { walletPickerOpen, closeWalletPicker, connect } = useWallet();
  const [copied, setCopied] = useState(false);
  if (!walletPickerOpen) return null;

  const mobile = isMobileBrowser();
  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      showToast('Link copied. Paste it in your wallet app browser.', 'success');
    } catch {
      showToast('Could not copy the link', 'error');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/70 p-0 sm:p-4" onClick={closeWalletPicker} role="dialog" aria-modal="true">
      <div className="card w-full sm:max-w-md rounded-b-none sm:rounded-b-card p-6 pb-8" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-start justify-between mb-2">
          <h2 className="text-lg font-bold">Connect a wallet</h2>
          <button onClick={closeWalletPicker} className="btn-ghost p-1.5" aria-label="Close"><X size={16} /></button>
        </div>

        {mobile ? (
          <>
            <p className="text-sm text-textSecondary mb-4">
              No wallet was found in this browser. Open Novyn inside your wallet app's browser to connect, then tap Connect Wallet again.
            </p>
            <div className="space-y-2 mb-4">
              {walletDeepLinks().map((w) => (
                <a key={w.name} href={w.href} className="flex items-center justify-between rounded-lg border border-border bg-surface px-4 py-3 hover:border-primary transition-colors">
                  <span className="font-semibold">Open in {w.name}</span>
                  <ExternalLink size={16} className="text-primary" />
                </a>
              ))}
            </div>
            <button onClick={copyLink} className="btn-ghost w-full flex items-center justify-center gap-2 text-sm">
              <Copy size={14} /> {copied ? 'Link copied' : 'Copy link for another wallet app'}
            </button>
          </>
        ) : (
          <>
            <p className="text-sm text-textSecondary mb-4">No wallet extension was found. Install one, refresh this page, then connect.</p>
            <div className="space-y-2 mb-4">
              <a href="https://metamask.io/download/" target="_blank" rel="noreferrer" className="flex items-center justify-between rounded-lg border border-border bg-surface px-4 py-3 hover:border-primary transition-colors"><span className="font-semibold">MetaMask</span><ExternalLink size={16} className="text-primary" /></a>
              <a href="https://rabby.io/" target="_blank" rel="noreferrer" className="flex items-center justify-between rounded-lg border border-border bg-surface px-4 py-3 hover:border-primary transition-colors"><span className="font-semibold">Rabby</span><ExternalLink size={16} className="text-primary" /></a>
              <a href="https://www.coinbase.com/wallet/downloads" target="_blank" rel="noreferrer" className="flex items-center justify-between rounded-lg border border-border bg-surface px-4 py-3 hover:border-primary transition-colors"><span className="font-semibold">Coinbase Wallet</span><ExternalLink size={16} className="text-primary" /></a>
            </div>
            <button onClick={() => { closeWalletPicker(); void connect(); }} className="btn-primary w-full text-sm">I installed one, try again</button>
          </>
        )}
      </div>
    </div>
  );
}
