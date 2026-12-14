import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Wallet, AlertTriangle, LogOut, Menu, X } from 'lucide-react';
import { useWallet } from '../contexts/WalletContext';
import { shortAddr } from '../lib/wallet';
import FaucetButton from './FaucetButton';
import { useResolverAccess } from '../lib/resolver';

const NAV = [
  { to: '/markets', label: 'Markets', match: (p: string) => p.startsWith('/markets') },
  { to: '/events', label: 'Events', match: (p: string) => p.startsWith('/events') },
  { to: '/intelligence', label: 'Intelligence', match: (p: string) => p === '/intelligence' || p === '/scorecard' },
  { to: '/developers', label: 'API', match: (p: string) => p === '/developers' },
  { to: '/create', label: 'Create', match: (p: string) => p === '/create' || p === '/create-event' },
  { to: '/portfolio', label: 'Portfolio', match: (p: string) => p === '/portfolio' },
];

export default function Header() {
  const { address, isOnLitVM, balance, connecting, connect, disconnect, switchToLitVM } = useWallet();
  const { pathname } = useLocation();
  const [open, setOpen] = useState(false);
  const { allowed: canResolve } = useResolverAccess(address);
  const nav = canResolve ? [...NAV, { to: '/resolve', label: 'Resolve', match: (p: string) => p === '/resolve' }] : NAV;

  useEffect(() => { setOpen(false); }, [pathname]);

  const navCls = (active: boolean) =>
    `text-sm font-medium transition-colors ${active ? 'text-white' : 'text-textSecondary hover:text-white'}`;

  return (
    <header className="sticky top-0 z-40 bg-background/95 border-b border-borderSubtle">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-2">
        <Link to="/" className="flex items-center gap-2 shrink-0">
          <img src="/logo.svg" alt="Novyn" className="w-9 h-9" />
          <div className="leading-tight">
            <div className="font-bold tracking-tight">Novyn</div>
            <div className="text-[10px] text-textSecondary font-mono">on LitVM</div>
          </div>
        </Link>

        <nav className="hidden md:flex items-center gap-6">
          {nav.map((n) => <Link key={n.to} to={n.to} className={navCls(n.match(pathname))}>{n.label}</Link>)}
        </nav>

        <div className="flex items-center gap-2">
          <div className="hidden sm:block"><FaucetButton compact /></div>
          {address && !isOnLitVM && (
            <button onClick={switchToLitVM} className="btn-danger flex items-center gap-2 text-sm px-3">
              <AlertTriangle size={16} /> <span className="hidden sm:inline">Switch to LitVM</span><span className="sm:hidden">Switch</span>
            </button>
          )}
          {!address ? (
            <button onClick={connect} disabled={connecting} className="btn-primary flex items-center gap-2 text-sm px-3 sm:px-4">
              <Wallet size={16} /> {connecting ? 'Connecting…' : <><span className="hidden sm:inline">Connect Wallet</span><span className="sm:hidden">Connect</span></>}
            </button>
          ) : (
            <div className="flex items-center gap-2">
              <div className="flex flex-col items-end leading-tight px-2.5 sm:px-3 py-1.5 rounded-control bg-surface border border-border">
                <span className="text-[10px] sm:text-xs text-textSecondary font-mono">{shortAddr(address)}</span>
                <span className="text-xs sm:text-sm font-mono font-semibold">{balance} <span className="text-primary">zkLTC</span></span>
              </div>
              <button onClick={disconnect} className="btn-ghost p-2 hidden md:block" title="Disconnect">
                <LogOut size={16} />
              </button>
            </div>
          )}
          <button onClick={() => setOpen((v) => !v)} className="btn-ghost p-2 md:hidden" aria-label={open ? 'Close menu' : 'Open menu'} aria-expanded={open}>
            {open ? <X size={18} /> : <Menu size={18} />}
          </button>
        </div>
      </div>

      {open && (
        <div className="md:hidden border-t border-borderSubtle bg-background px-4 pb-4 pt-2">
          <nav className="flex flex-col">
            {nav.map((n) => (
              <Link key={n.to} to={n.to} className={`py-3 border-b border-borderSubtle ${navCls(n.match(pathname))}`}>{n.label}</Link>
            ))}
          </nav>
          <div className="flex items-center gap-2 mt-4">
            <FaucetButton compact />
            {address && (
              <button onClick={() => { disconnect(); setOpen(false); }} className="btn-ghost flex items-center gap-2 text-sm">
                <LogOut size={16} /> Disconnect
              </button>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
