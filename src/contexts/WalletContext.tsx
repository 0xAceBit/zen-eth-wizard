import { createContext, useCallback, useContext, useEffect, useMemo, useState, ReactNode } from 'react';
import { formatEther } from 'ethers';
import {
  NoWalletError, ensureLitVMNetwork, friendlyError, getInjected, getProvider, getReadProvider,
  requestAccounts, syncLitVMNetworkConfig, waitForInjected,
} from '../lib/wallet';
import { LITVM_CHAIN_ID } from '../config/network';
import { showToast } from '../components/Toaster';

type WalletState = {
  address: string | null;
  chainId: number | null;
  balance: string; // in zkLTC, human-readable
  isOnLitVM: boolean;
  connecting: boolean;
  walletPickerOpen: boolean;
  closeWalletPicker: () => void;
  connect: () => Promise<void>;
  disconnect: () => void;
  switchToLitVM: () => Promise<void>;
  refreshBalance: () => Promise<void>;
};

const WalletContext = createContext<WalletState | null>(null);

export function WalletProvider({ children }: { children: ReactNode }) {
  const [address, setAddress] = useState<string | null>(null);
  const [chainId, setChainId] = useState<number | null>(null);
  const [balance, setBalance] = useState<string>('0');
  const [connecting, setConnecting] = useState(false);
  const [walletPickerOpen, setWalletPickerOpen] = useState(false);
  const [walletReady, setWalletReady] = useState(() => !!getInjected());

  const isOnLitVM = chainId === LITVM_CHAIN_ID;

  const refreshChain = useCallback(async () => {
    const p = getProvider();
    if (!p) return;
    try {
      const net = await p.getNetwork();
      setChainId(Number(net.chainId));
    } catch {}
  }, []);

  const refreshBalance = useCallback(async () => {
    if (!address) { setBalance('0'); return; }
    try {
      const bal = await getReadProvider().getBalance(address);
      setBalance(parseFloat(formatEther(bal)).toFixed(4));
    } catch {
      setBalance('0');
    }
  }, [address]);

  const connect = useCallback(async () => {
    setConnecting(true);
    try {
      const accts = await requestAccounts();
      setAddress(accts[0] ?? null);
      setWalletReady(true);
      try {
        await ensureLitVMNetwork();
      } catch (e: any) {
        showToast(friendlyError(e, 'Could not switch to LitVM. Switch the network in your wallet.'), 'error');
      }
      await refreshChain();
    } catch (e: any) {
      if (e instanceof NoWalletError) setWalletPickerOpen(true);
      else showToast(friendlyError(e, 'Could not connect your wallet'), 'error');
    } finally {
      setConnecting(false);
    }
  }, [refreshChain]);

  const switchToLitVM = useCallback(async () => {
    try {
      await ensureLitVMNetwork();
      await refreshChain();
    } catch (e: any) {
      if (e instanceof NoWalletError) setWalletPickerOpen(true);
      else showToast(friendlyError(e, 'Could not switch to LitVM'), 'error');
    }
  }, [refreshChain]);

  const disconnect = useCallback(() => {
    setAddress(null);
    setBalance('0');
  }, []);

  // Wallet app browsers can inject the wallet after the page loads, so wait for it, then restore the account.
  useEffect(() => {
    let cancelled = false;
    waitForInjected().then((eth) => {
      if (cancelled || !eth) return;
      setWalletReady(true);
      eth.request({ method: 'eth_accounts' })
        .then((accs: string[]) => { if (!cancelled && accs?.[0]) setAddress(accs[0]); })
        .catch(() => {});
      void refreshChain();
    });
    return () => { cancelled = true; };
  }, [refreshChain]);

  // Event listeners
  useEffect(() => {
    const eth = getInjected();
    if (!walletReady || !eth?.on) return;
    const onAccounts = (accs: string[]) => setAddress(accs[0] ?? null);
    const onChain = (cid: string) => setChainId(parseInt(cid, 16));
    eth.on('accountsChanged', onAccounts);
    eth.on('chainChanged', onChain);
    return () => {
      eth.removeListener?.('accountsChanged', onAccounts);
      eth.removeListener?.('chainChanged', onChain);
    };
  }, [walletReady]);

  useEffect(() => { refreshBalance(); }, [address, chainId, refreshBalance]);

  // Ask already-connected wallets to update their saved LitVM entry to the current RPC and explorer.
  useEffect(() => {
    if (address && chainId === LITVM_CHAIN_ID) { void syncLitVMNetworkConfig(); }
  }, [address, chainId]);

  const closeWalletPicker = useCallback(() => setWalletPickerOpen(false), []);

  const value = useMemo<WalletState>(() => ({
    address, chainId, balance, isOnLitVM, connecting, walletPickerOpen, closeWalletPicker,
    connect, disconnect, switchToLitVM, refreshBalance,
  }), [address, chainId, balance, isOnLitVM, connecting, walletPickerOpen, closeWalletPicker, connect, disconnect, switchToLitVM, refreshBalance]);

  return <WalletContext.Provider value={value}>{children}</WalletContext.Provider>;
}

export function useWallet() {
  const ctx = useContext(WalletContext);
  if (!ctx) throw new Error('useWallet must be used within WalletProvider');
  return ctx;
}
