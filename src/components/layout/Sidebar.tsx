import { useEffect, useRef, useState } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import {
  LayoutDashboard, CalendarDays, ClipboardList, Inbox, LayoutTemplate, Building2, X, MonitorPlay, ExternalLink,
  UsersRound, FolderArchive, BookUser, Search
} from 'lucide-react';
import { useLanguage } from '../../i18n';
import { useAuth } from '../../contexts/AuthContext';
import { useCampus } from '../../contexts/CampusContext';
import { useActiveRequestCounts } from '../../hooks/useRequests';
import { useSlidingIndicator } from '../../hooks/useSlidingIndicator';
import { activeRequestTotal } from '../../lib/requestAlerts';
import { cn } from '../../lib/utils';
import { Ribbons } from '../ui/Ribbons';
import { openGlobalSearch } from './GlobalSearch';

interface SidebarProps {
  open: boolean;
  onClose: () => void;
}

/** Pops when the number changes while the page is open, not when the page opens */
function CountBadge({ count, label }: { count: number; label: string }) {
  const last = useRef(count);
  const [changes, setChanges] = useState(0);
  useEffect(() => {
    if (last.current === count) return;
    last.current = count;
    setChanges((n) => n + 1);
  }, [count]);
  return (
    <span
      key={changes}
      className={cn('shrink-0 rounded-full bg-amber-100 px-2 py-0.5 text-xs font-bold tabular-nums text-amber-950', changes > 0 && 'animate-badge-pop')}
    >
      <span aria-hidden>{count}</span>
      <span className="sr-only">{label}</span>
    </span>
  );
}

export function Sidebar({ open, onClose }: SidebarProps) {
  const { t } = useLanguage();
  const { isEventsTeam, isAdmin, profile } = useAuth();
  const { campusFilter } = useCampus();
  const { data: requestCounts = {} } = useActiveRequestCounts(campusFilter);
  const departmentCount = profile?.department_id ? activeRequestTotal(requestCounts, profile.department_id) : 0;
  const requestCount = profile?.department_id && !isEventsTeam ? departmentCount : activeRequestTotal(requestCounts);

  // Read here so the highlight is measured again whenever the page changes
  useLocation();
  const menuRef = useRef<HTMLDivElement>(null);
  const highlight = useSlidingIndicator(menuRef, '[aria-current="page"]');

  const closeRef = useRef<HTMLButtonElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  // On a phone the menu is a drawer over the page: Escape closes it, the page
  // behind stays put, and the focus goes in and comes back
  useEffect(() => {
    if (!open) return;
    const opener = document.activeElement as HTMLElement | null;
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCloseRef.current();
    };
    document.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
      if (opener?.isConnected) opener.focus({ preventScroll: true });
    };
  }, [open]);

  const items = [
    { to: '/', icon: LayoutDashboard, label: t('nav.dashboard'), show: true },
    { to: '/events', icon: ClipboardList, label: t('nav.events'), show: true },
    { to: '/requests', icon: Inbox, label: t('nav.requests'), show: true, count: requestCount },
    { to: '/calendar', icon: CalendarDays, label: t('nav.calendar'), show: true },
    { to: '/contacts', icon: BookUser, label: t('nav.contacts'), show: true },
    { to: '/templates', icon: LayoutTemplate, label: t('nav.templates'), show: isEventsTeam },
    { to: '/archive', icon: FolderArchive, label: t('nav.archive'), show: isEventsTeam },
    { to: '/my-department', icon: Building2, label: t('nav.myDepartment'), show: !!profile?.department_id, count: departmentCount },
    { to: '/users', icon: UsersRound, label: t('nav.users'), show: isAdmin }
  ];

  const row = 'group relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold-300';
  const quiet = 'text-white/80 hover:bg-white/[.08] hover:text-white';
  const icon = 'h-[18px] w-[18px] shrink-0 transition-transform duration-200 ease-snap group-hover:translate-x-0.5';

  return (
    <>
      {open && <div className="fixed inset-0 z-30 animate-fade-in bg-navy-950/60 backdrop-blur-[2px] lg:hidden" onClick={onClose} />}
      <aside
        aria-label={t('app.name')}
        className={cn(
          'fixed inset-y-0 left-0 z-40 isolate flex w-64 flex-col overflow-hidden text-white',
          'bg-navy-800 bg-[linear-gradient(180deg,#1f466d_0%,#1a3c5e_38%,#122b44_100%)] dark:bg-navy-950 dark:bg-none dark:ring-1 dark:ring-white/5',
          // Hidden, not only moved away: its links must not be reachable while it is closed
          'transition-[transform,visibility] duration-300 ease-settle lg:visible lg:translate-x-0',
          open ? 'visible translate-x-0 shadow-2xl' : 'invisible -translate-x-full'
        )}
      >
        <Ribbons quiet />
        <div className="flex items-center justify-between px-5 py-5">
          <img src="/brand/logo-landscape-dark.png" width={960} height={239} decoding="async" alt="HeadStart International School" className="h-11 w-auto object-contain" />
          <button
            ref={closeRef}
            type="button"
            onClick={onClose}
            className="-mr-1.5 rounded-xl p-2 text-white/70 transition-colors hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold-300 lg:hidden"
            aria-label={t('nav.closeMenu')}
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="px-5 pb-4">
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-gold-400">{t('app.name')}</p>
        </div>
        <nav aria-label={t('app.name')} className="flex-1 overflow-y-auto px-3 pb-6 pt-1">
          {/* On a phone the search is also here, for screens too narrow for the top bar icon */}
          <button
            type="button"
            onClick={() => {
              onClose();
              openGlobalSearch();
            }}
            className="mb-3 flex w-full items-center gap-3 rounded-xl border border-white/15 px-3 py-2.5 text-sm font-medium text-white/80 transition-colors hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold-300 lg:hidden"
          >
            <Search className="h-[18px] w-[18px]" />
            {t('search.button')}
          </button>
          <div ref={menuRef} className="relative isolate flex flex-col gap-1">
            {/* One highlight that travels to the page you open */}
            <span
              aria-hidden="true"
              style={highlight.style}
              className={cn(
                'absolute left-0 top-0 -z-10 rounded-xl bg-gradient-to-b from-gold-300 to-gold-400 shadow-[inset_0_1px_0_rgba(255,255,255,.5),0_6px_16px_-8px_rgba(240,179,35,.7)]',
                highlight.glide && 'transition-[transform,height] duration-300 ease-snap'
              )}
            />
            {items
              .filter((item) => item.show)
              .map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.to === '/'}
                  onClick={onClose}
                  className={({ isActive }) => cn(row, isActive ? 'font-bold text-navy-950' : quiet)}
                >
                  <item.icon className={icon} />
                  <span className="min-w-0 flex-1">{item.label}</span>
                  {!!item.count && (
                    <CountBadge count={item.count} label={t('requestAlerts.active').replace('{count}', String(item.count))} />
                  )}
                </NavLink>
              ))}
          </div>
          <div className="mt-5 border-t border-white/10 pt-4">
            <p className="mb-2 px-3 text-[10px] font-bold uppercase tracking-[0.18em] text-white/50">
              {t('display.liveBoard')}
            </p>
            <a href="/display" target="_blank" rel="noopener" className={cn(row, quiet)}>
              <MonitorPlay className={icon} />
              <span className="flex-1">{t('display.boardTitle')}</span>
              <ExternalLink className="h-3.5 w-3.5 opacity-50 transition-transform duration-200 group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
            </a>
          </div>
        </nav>
        <div className="border-t border-white/10 px-5 py-4">
          <p className="text-xs text-white/60">{t('app.school')}</p>
        </div>
      </aside>
    </>
  );
}
