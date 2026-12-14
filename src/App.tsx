import { lazy, Suspense } from 'react';
import { Routes, Route, useLocation } from 'react-router-dom';
import Header from './components/Header';
import Toaster, { showToast } from './components/Toaster';
import WalletPicker from './components/WalletPicker';
import SiteFooter from './components/SiteFooter';
import Privacy from './pages/Privacy';
import Terms from './pages/Terms';
const Developers = lazy(() => import('./pages/Developers'));
const Embed = lazy(() => import('./pages/Embed'));
const Intelligence = lazy(() => import('./pages/Intelligence'));
const Scorecard = lazy(() => import('./pages/Scorecard'));
const ResolverConsole = lazy(() => import('./pages/ResolverConsole'));
const Loading = <div className="pt-20 text-center text-textSecondary">Loading…</div>;
import Landing from './pages/Landing';
import Markets from './pages/Markets';
import MarketDetail from './pages/MarketDetail';
import Portfolio from './pages/Portfolio';
import CreateMarket from './pages/CreateMarket';
import Events from './pages/Events';
import EventDetail from './pages/EventDetail';
import CreateEvent from './pages/CreateEvent';

export { showToast };

export default function App() {
  const { pathname } = useLocation();
  if (pathname.startsWith('/embed/')) {
    return <Suspense fallback={null}><Embed /></Suspense>;
  }
  return (
    <div className="min-h-screen bg-mesh text-white">
      <Header />
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pb-24">
        <Routes>
          <Route path="/" element={<Landing />} />
          <Route path="/markets" element={<Markets />} />
          <Route path="/markets/:id" element={<MarketDetail />} />
          <Route path="/create" element={<CreateMarket />} />
          <Route path="/events" element={<Events />} />
          <Route path="/events/:id" element={<EventDetail />} />
          <Route path="/create-event" element={<CreateEvent />} />
          <Route path="/portfolio" element={<Portfolio />} />
          <Route path="/privacy" element={<Privacy />} />
          <Route path="/terms" element={<Terms />} />
          <Route path="/developers" element={<Suspense fallback={Loading}><Developers /></Suspense>} />
          <Route path="/intelligence" element={<Suspense fallback={Loading}><Intelligence /></Suspense>} />
          <Route path="/scorecard" element={<Suspense fallback={Loading}><Scorecard /></Suspense>} />
          <Route path="/resolve" element={<Suspense fallback={Loading}><ResolverConsole /></Suspense>} />
        </Routes>
      </main>
      {pathname !== '/' && <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8"><SiteFooter /></div>}
      <WalletPicker />
      <Toaster />
    </div>
  );
}
