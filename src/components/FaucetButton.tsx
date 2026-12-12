import { Droplets } from 'lucide-react';
import { LITVM_FAUCET_URL } from '../config/network';
import { useWallet } from '../contexts/WalletContext';
import { showToast } from './Toaster';

export default function FaucetButton({ compact = false }: { compact?: boolean }) {
  const { address } = useWallet();

  const handle = () => {
    // Copy the address first (needs the tap), then open the faucet in the same tap so mobile browsers allow it.
    const copy = address ? navigator.clipboard?.writeText(address) : undefined;
    window.open(LITVM_FAUCET_URL, '_blank', 'noopener,noreferrer');
    if (!address) {
      showToast('Open the faucet and paste your wallet address', 'info');
    } else if (copy) {
      copy
        .then(() => showToast('Address copied. Paste it into the faucet to receive zkLTC', 'success'))
        .catch(() => showToast('Open the faucet and paste your address', 'info'));
    }
  };

  return (
    <button onClick={handle} className={`btn-ghost flex items-center gap-2 text-sm ${compact ? '' : 'px-5 py-3'}`}>
      <Droplets size={16} className="text-secondary" />
      {compact ? 'Faucet' : 'Get zkLTC from Faucet'}
    </button>
  );
}
