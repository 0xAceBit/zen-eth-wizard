import { Link } from 'react-router-dom';

export default function SiteFooter() {
  return (
    <footer className="mt-16 border-t border-borderSubtle py-6 flex flex-col sm:flex-row items-center justify-between gap-3 text-[11px] text-textSecondary font-mono">
      <span>© {new Date().getFullYear()} Novyn. Testnet only. Not financial advice.</span>
      <span className="flex items-center gap-3">
        <Link to="/developers" className="hover:text-white transition-colors">API</Link>
        <span>·</span>
        <Link to="/privacy" className="hover:text-white transition-colors">Privacy Policy</Link>
        <span>·</span>
        <Link to="/terms" className="hover:text-white transition-colors">Terms of Service</Link>
      </span>
    </footer>
  );
}
