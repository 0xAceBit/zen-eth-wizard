import { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';

export function LegalSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mb-8">
      <h2 className="text-lg font-bold mb-2">{title}</h2>
      <div className="text-sm text-textSecondary leading-relaxed space-y-3">{children}</div>
    </section>
  );
}

export default function LegalLayout({ title, updated, children }: { title: string; updated: string; children: ReactNode }) {
  return (
    <div className="pt-10 max-w-3xl mx-auto">
      <Link to="/" className="text-sm text-textSecondary hover:text-white flex items-center gap-1 mb-6"><ArrowLeft size={14} /> Back to Novyn</Link>
      <h1 className="text-3xl font-bold mb-1">{title}</h1>
      <p className="text-xs text-textSecondary font-mono mb-8">Last updated: {updated}</p>
      {children}
      <p className="text-xs text-textSecondary border-t border-borderSubtle pt-6 mt-10">
        Questions? Reach the Novyn team through the links in the footer (X or Discord).
      </p>
    </div>
  );
}
