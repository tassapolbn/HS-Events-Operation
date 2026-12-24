import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import {
  Bell, CalendarDays, Globe, Inbox, Info, LogOut, Mail, Menu, MessageCircleQuestion, Moon, Sun, type LucideIcon
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { useCampus, type CampusFilter } from '../../contexts/CampusContext';
import { useTheme } from '../../contexts/ThemeContext';
import { useLanguage } from '../../i18n';
import { useNotificationsFeed, useMarkNotificationsRead } from '../../hooks/useNotifications';
import { revealTheme } from '../../lib/themeReveal';
import { cn, formatDateTime, initialOf, timeAgo } from '../../lib/utils';
import type { AppNotification } from '../../types';
import { Segmented } from '../ui/Segmented';
import { GlobalSearch } from './GlobalSearch';

/**
 * Covers the page while a header menu is open, so a tap anywhere else only closes it.
 * Rendered on the page rather than inside the header: the header's backdrop blur would
 * otherwise shrink a fixed layer to the header's own size. It sits just below the header,
 * which keeps the open menu and the header buttons above it.
 */
function TapOutside({ onClose }: { onClose: () => void }) {
  return createPortal(<div className="fixed inset-0 z-[15]" aria-hidden="true" onClick={onClose} />, document.body);
}

/** Escape closes an open header menu and gives the focus back to its button */
function useHeaderMenu() {
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      setOpen(false);
      button.current?.focus();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open]);
  return { open, setOpen, button };
}

const KIND: Record<AppNotification['kind'], { icon: LucideIcon; look: string }> = {
  question: { icon: MessageCircleQuestion, look: 'bg-gold-100 text-gold-800 dark:bg-gold-950/60 dark:text-gold-300' },
  event: { icon: CalendarDays, look: 'bg-navy-100 text-navy-700 dark:bg-navy-900 dark:text-navy-200' },
  request: { icon: Inbox, look: 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300' },
  system: { icon: Info, look: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300' }
};

const iconButton =
  'relative shrink-0 rounded-xl p-2 text-slate-600 transition-[background-color,color,transform] duration-150 hover:bg-slate-100 hover:text-navy-800 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-navy-500 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white dark:focus-visible:ring-gold-400';

export function Topbar({ menuOpen: drawerOpen, onMenuClick }: { menuOpen: boolean; onMenuClick: () => void }) {
  const { profile, signOut } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const { campus, setCampus } = useCampus();
  const { lang, setLang, t } = useLanguage();
  const navigate = useNavigate();
  const inbox = useHeaderMenu();
  const account = useHeaderMenu();

  const { data: notifications } = useNotificationsFeed(profile?.id);
  const markRead = useMarkNotificationsRead(profile?.id);
  const unreadCount = (notifications ?? []).filter((n) => !n.read).length;

  // The bell swings when something new arrives while the app is open, never on opening it
  const lastUnread = useRef<number | null>(null);
  const [rings, setRings] = useState(0);
  useEffect(() => {
    if (!notifications) return;
    if (lastUnread.current !== null && unreadCount > lastUnread.current) setRings((n) => n + 1);
    lastUnread.current = unreadCount;
  }, [notifications, unreadCount]);

  const openNotifications = () => {
    inbox.setOpen((v) => !v);
    account.setOpen(false);
  };

  const handleNotificationClick = (eventId: string | null, requestId: string | null, id: string) => {
    markRead.mutate([id]);
    inbox.setOpen(false);
    if (eventId) navigate(`/events/${eventId}`);
    else if (requestId) navigate(`/requests/${requestId}`);
  };

  const initials = (profile?.full_name ?? '').trim().split(/\s+/).slice(0, 2).map(initialOf).join('');
  const themeLabel = theme === 'dark' ? t('common.lightMode') : t('common.darkMode');
  const ThemeIcon = theme === 'dark' ? Sun : Moon;

  return (
    // Phones get tighter spacing, a short campus label and the theme switch inside the
    // account menu, so the bell and the account menu stay on screen down to 320px
    <header className="sticky top-0 z-20 flex h-16 items-center gap-1 border-b border-slate-200/80 bg-white/85 px-2 backdrop-blur-md dark:border-slate-800 dark:bg-slate-950/85 min-[380px]:gap-1.5 min-[380px]:px-3 sm:gap-3 sm:px-4 lg:px-6">
      <button type="button" onClick={onMenuClick} className={cn(iconButton, 'lg:hidden')} aria-label={t('nav.openMenu')} aria-expanded={drawerOpen}>
        <Menu className="h-5 w-5" />
      </button>
      {/* Search everything (Ctrl+K). A full field on wider screens, an icon on
          phones. The narrowest phones open it from the menu instead. */}
      <div className="hidden shrink-0 min-[360px]:block md:flex md:min-w-0 md:flex-1 md:items-center md:pr-2">
        <GlobalSearch />
      </div>
      <div className="flex-1 md:hidden" />

      {/* Campus switcher: filters every admin list. All manages both campuses. */}
      <Segmented<CampusFilter>
        look="soft"
        size="sm"
        label={t('campus.label')}
        value={campus}
        onChange={setCampus}
        options={[
          { value: 'ALL', label: t('campus.all'), shortLabel: t('common.all') },
          { value: 'HSC', label: 'HSC' },
          { value: 'HSN', label: 'HSN' }
        ]}
        className="shrink-0"
      />

      {/* Language toggle */}
      <button
        type="button"
        onClick={() => setLang(lang === 'en' ? 'th' : 'en')}
        className={cn(iconButton, 'flex items-center gap-1.5 text-sm font-medium sm:px-3')}
        title={t('common.language')}
        aria-label={`${t('common.language')}: ${lang === 'en' ? 'EN' : 'ไทย'}`}
      >
        <Globe className="hidden h-4 w-4 sm:block" />
        {lang === 'en' ? 'EN' : 'ไทย'}
      </button>

      {/* Theme toggle (in the account menu on phones) */}
      <button
        type="button"
        onClick={(e) => revealTheme(toggleTheme, e.currentTarget)}
        className={cn(iconButton, 'hidden sm:block')}
        title={themeLabel}
        aria-label={themeLabel}
      >
        <ThemeIcon key={theme} className="h-5 w-5 animate-tick-pop" />
      </button>

      {/* Notifications */}
      <div className="relative shrink-0">
        <button
          ref={inbox.button}
          type="button"
          onClick={openNotifications}
          className={iconButton}
          title={t('notifications.title')}
          aria-label={unreadCount > 0 ? `${t('notifications.title')} (${unreadCount})` : t('notifications.title')}
          aria-haspopup="true"
          aria-expanded={inbox.open}
        >
          <Bell key={`bell-${rings}`} className={cn('h-5 w-5 origin-top', rings > 0 && 'animate-bell')} />
          {unreadCount > 0 && (
            <span
              key={`count-${rings}`}
              className={cn(
                'absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-500 px-1 text-[10px] font-bold text-white ring-2 ring-white dark:ring-slate-950',
                rings > 0 && 'animate-badge-pop'
              )}
            >
              {unreadCount > 9 ? '9+' : unreadCount}
            </span>
          )}
        </button>
        {inbox.open && (
          <>
            <TapOutside onClose={() => inbox.setOpen(false)} />
            {/* A full-width sheet under the header on phones, a dropdown from the bell on larger screens */}
            <div className="fixed inset-x-2 top-[4.5rem] z-40 origin-top-right animate-dialog-in overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-lift dark:border-slate-700 dark:bg-slate-900 sm:absolute sm:inset-x-auto sm:right-0 sm:top-auto sm:mt-2 sm:w-96">
              <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3 dark:border-slate-800">
                <p className="text-sm font-semibold">{t('notifications.title')}</p>
                {unreadCount > 0 && (
                  <button
                    type="button"
                    onClick={() => markRead.mutate((notifications ?? []).filter((n) => !n.read).map((n) => n.id))}
                    className="-my-1 rounded-lg px-2 py-1 text-xs font-semibold text-navy-700 transition-colors hover:bg-navy-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-navy-500 dark:text-gold-400 dark:hover:bg-slate-800"
                  >
                    {t('common.markAllRead')}
                  </button>
                )}
              </div>
              <div className="max-h-[min(24rem,70vh)] overflow-y-auto overscroll-contain">
                {(notifications ?? []).length === 0 ? (
                  <p className="px-4 py-8 text-center text-sm text-slate-500 dark:text-slate-400">{t('notifications.empty')}</p>
                ) : (
                  (notifications ?? []).map((n) => {
                    const kind = KIND[n.kind] ?? KIND.system;
                    return (
                      <button
                        key={n.id}
                        type="button"
                        onClick={() => handleNotificationClick(n.event_id, n.request_id, n.id)}
                        className={cn(
                          'flex w-full items-start gap-3 px-4 py-3 text-left transition-colors hover:bg-slate-50 focus-visible:bg-slate-100 focus-visible:outline-none dark:hover:bg-slate-800 dark:focus-visible:bg-slate-800',
                          !n.read && 'bg-navy-50/70 dark:bg-navy-900/30'
                        )}
                      >
                        <span className={cn('mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full', kind.look)}>
                          <kind.icon className="h-4 w-4" aria-hidden="true" />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className={cn('block truncate text-sm text-slate-800 dark:text-slate-100', n.read ? 'font-medium' : 'font-bold')}>{n.title}</span>
                          <span className="block text-xs text-slate-500 dark:text-slate-400">{n.body}</span>
                          <span className="mt-1 flex flex-wrap items-center gap-x-2 text-[11px] text-slate-500 dark:text-slate-400">
                            <time dateTime={n.created_at} title={formatDateTime(n.created_at, lang)}>{timeAgo(n.created_at, lang)}</time>
                            {n.email_sent && (
                              <span className="inline-flex items-center gap-0.5 text-emerald-700 dark:text-emerald-400">
                                <Mail className="h-3 w-3" /> {t('notifications.emailSent')}
                              </span>
                            )}
                          </span>
                        </span>
                        {!n.read && <span aria-hidden="true" className="mt-2 h-2 w-2 shrink-0 rounded-full bg-gold-400" />}
                      </button>
                    );
                  })
                )}
              </div>
            </div>
          </>
        )}
      </div>

      {/* User menu */}
      <div className="relative shrink-0">
        <button
          ref={account.button}
          type="button"
          onClick={() => { account.setOpen((v) => !v); inbox.setOpen(false); }}
          aria-haspopup="true"
          aria-expanded={account.open}
          aria-label={`${t('nav.account')}: ${profile?.full_name ?? ''}`}
          className="flex items-center gap-2 rounded-xl p-1 transition-[background-color,transform] duration-150 sm:p-1.5 hover:bg-slate-100 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-navy-500 dark:hover:bg-slate-800 dark:focus-visible:ring-gold-400"
        >
          <span className="flex h-8 w-8 items-center justify-center rounded-full bg-gradient-to-b from-navy-600 to-navy-800 text-xs font-bold text-gold-300 dark:from-gold-300 dark:to-gold-400 dark:text-navy-900">
            {initials}
          </span>
          <span className="hidden text-sm font-medium text-slate-700 dark:text-slate-200 md:block">
            {profile?.full_name}
          </span>
        </button>
        {account.open && (
          <>
            <TapOutside onClose={() => account.setOpen(false)} />
            <div className="absolute right-0 z-40 mt-2 w-60 origin-top-right animate-dialog-in overflow-hidden rounded-2xl border border-slate-200 bg-white py-1 shadow-lift dark:border-slate-700 dark:bg-slate-900">
              <div className="border-b border-slate-100 px-4 py-3 dark:border-slate-800">
                <p className="truncate text-sm font-semibold text-slate-800 dark:text-slate-100">{profile?.full_name}</p>
                <p className="truncate text-xs text-slate-500 dark:text-slate-400">{profile?.email}</p>
              </div>
              <button
                type="button"
                onClick={(e) => revealTheme(toggleTheme, e.currentTarget)}
                className="flex w-full items-center gap-2.5 px-4 py-3 text-sm text-slate-700 hover:bg-slate-50 focus-visible:bg-slate-100 focus-visible:outline-none dark:text-slate-200 dark:hover:bg-slate-800 sm:hidden"
              >
                <ThemeIcon className="h-4 w-4" />
                {themeLabel}
              </button>
              <button
                type="button"
                onClick={() => signOut()}
                className="flex w-full items-center gap-2.5 px-4 py-3 text-sm text-red-600 hover:bg-red-50 focus-visible:bg-red-50 focus-visible:outline-none dark:text-red-400 dark:hover:bg-red-950/50 dark:focus-visible:bg-red-950/50"
              >
                <LogOut className="h-4 w-4" /> {t('common.signOut')}
              </button>
            </div>
          </>
        )}
      </div>
    </header>
  );
}
