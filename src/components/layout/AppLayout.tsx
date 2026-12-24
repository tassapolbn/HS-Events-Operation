import { Suspense, useLayoutEffect, useRef, useState } from 'react';
import { Outlet, useLocation, useNavigationType } from 'react-router-dom';
import { useLanguage } from '../../i18n';
import { Sidebar } from './Sidebar';
import { Topbar } from './Topbar';
import { ConnectionBar } from './ConnectionBar';
import { TodayAlerts } from './TodayAlerts';
import { RequestAlerts } from './RequestAlerts';
import { PageSkeleton } from '../ui/Skeleton';

/**
 * A page opened from a link starts at its top, however far down the list the
 * link was. Going back or forward keeps the place the browser remembers, and a
 * change of only the filters in the address does not move the page.
 */
function ScrollToTop() {
  const { pathname } = useLocation();
  const navigation = useNavigationType();
  const last = useRef(pathname);
  useLayoutEffect(() => {
    if (last.current === pathname) return;
    last.current = pathname;
    if (navigation !== 'POP') window.scrollTo({ top: 0, behavior: 'instant' });
  }, [pathname, navigation]);
  return null;
}

export function AppLayout() {
  const { t } = useLanguage();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  return (
    <div className="min-h-screen">
      <ScrollToTop />
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[60] focus:rounded-xl focus:bg-gold-400 focus:px-4 focus:py-2.5 focus:text-sm focus:font-bold focus:text-navy-950 focus:shadow-lift focus:outline-none focus:ring-2 focus:ring-navy-800"
        onClick={(e) => {
          // Moving the focus is enough; the address keeps its meaning for the router
          e.preventDefault();
          document.getElementById('main')?.focus();
        }}
      >
        {t('nav.skip')}
      </a>
      <Sidebar open={sidebarOpen} onClose={() => setSidebarOpen(false)} />
      <div className="lg:pl-64">
        <Topbar menuOpen={sidebarOpen} onMenuClick={() => setSidebarOpen(true)} />
        <ConnectionBar />
        {/* What is on today and tomorrow */}
        <TodayAlerts />
        <RequestAlerts />
        <main id="main" tabIndex={-1} className="mx-auto max-w-7xl px-4 py-6 focus:outline-none lg:px-8">
          <Suspense fallback={<PageSkeleton />}>
            <Outlet />
          </Suspense>
        </main>
      </div>
    </div>
  );
}
