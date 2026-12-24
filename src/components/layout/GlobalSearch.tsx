import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import {
  BookUser, CalendarDays, ClipboardList, CornerDownLeft, ExternalLink, FolderArchive, History, Inbox, Loader2, Mail, Phone, Search, UserRound, X,
  type LucideIcon
} from 'lucide-react';
import { useExitGhost } from '../../hooks/useExitGhost';
import { useGlobalSearch } from '../../hooks/useGlobalSearch';
import { useDepartments } from '../../hooks/useDepartments';
import { useQuickActions, type AppAction } from '../../hooks/useQuickActions';
import { useAuth } from '../../contexts/AuthContext';
import { useLanguage, type TKey } from '../../i18n';
import { matchActions, type QuickActionGroup } from '../../lib/quickActions';
import { readRecentEvents, type RecentEvent } from '../../lib/recentEvents';
import { flattenSearch, moveSelection, searchable, SEARCH_GROUPS, type SearchGroup, type SearchHit } from '../../lib/searchResults';
import { toneOf } from '../../lib/tone';
import { cn, formatDate } from '../../lib/utils';

const GROUP_ICON: Record<SearchGroup, typeof Search> = {
  events: CalendarDays,
  tasks: ClipboardList,
  requests: Inbox,
  contacts: BookUser,
  people: UserRound
};

const ACTION_GROUPS: Array<{ group: QuickActionGroup; title: TKey }> = [
  { group: 'create', title: 'search.create' },
  { group: 'go', title: 'search.goTo' },
  { group: 'setting', title: 'search.settings' }
];

/** Actions offered above the results once something is typed */
const MOST_ACTIONS = 4;

const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);

/** Other parts of the page (the phone menu) open the search with this event */
export const OPEN_SEARCH_EVENT = 'eventops:open-search';

export function openGlobalSearch(): void {
  window.dispatchEvent(new Event(OPEN_SEARCH_EVENT));
}

/**
 * One search for the whole app: a button in the top bar, or Ctrl+K (Cmd+K on
 * a Mac) from anywhere. Finds events, jobs, requests (archived ones too),
 * saved contacts and people. Before anything is typed it offers the events
 * opened last and what can be done from here.
 */
export function GlobalSearch() {
  const { t } = useLanguage();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && !event.altKey && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setOpen((value) => !value);
      }
    };
    const onOpen = () => setOpen(true);
    document.addEventListener('keydown', onKey);
    window.addEventListener(OPEN_SEARCH_EVENT, onOpen);
    return () => {
      document.removeEventListener('keydown', onKey);
      window.removeEventListener(OPEN_SEARCH_EVENT, onOpen);
    };
  }, []);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="flex min-w-0 items-center gap-2 rounded-xl p-2 text-slate-600 transition-[background-color,border-color] duration-150 hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-navy-500 dark:text-slate-300 dark:hover:bg-slate-800 dark:focus-visible:ring-gold-400 md:w-full md:max-w-sm md:border md:border-slate-200 md:bg-slate-50 md:px-3 md:py-1.5 md:text-slate-500 md:hover:border-slate-300 md:dark:border-slate-700 md:dark:bg-slate-900 md:dark:text-slate-400 md:dark:hover:border-slate-600"
        title={`${t('search.button')} (${isMac ? '⌘' : 'Ctrl'}+K)`}
        aria-label={t('search.button')}
        aria-keyshortcuts="Control+K Meta+K"
        data-global-search-button
      >
        <Search className="h-5 w-5 shrink-0 md:h-4 md:w-4" />
        <span className="hidden flex-1 truncate text-left text-sm md:block">{t('search.button')}</span>
        <kbd className="hidden rounded-md border border-slate-200 bg-white px-1.5 py-0.5 font-sans text-[10px] font-semibold text-slate-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400 lg:block">
          {isMac ? '⌘K' : 'Ctrl K'}
        </kbd>
      </button>
      {open && <SearchDialog onClose={() => setOpen(false)} />}
    </>
  );
}

/** One line of the list, whatever it is: the arrow keys walk through all of them */
type Row = { key: string; href: string | null } & (
  | { kind: 'action'; action: AppAction }
  | { kind: 'recent'; event: RecentEvent }
  | { kind: 'hit'; hit: SearchHit }
);

interface Section {
  key: string;
  title: string;
  icon?: LucideIcon;
  rows: Row[];
}

const actionRow = (action: AppAction): Row => ({ key: `action:${action.id}`, href: 'action', kind: 'action', action });

function SearchDialog({ onClose }: { onClose: () => void }) {
  const { t, lang, deptName } = useLanguage();
  const { isAdmin } = useAuth();
  const navigate = useNavigate();
  const { data: departments } = useDepartments();
  const actions = useQuickActions();
  const [recent] = useState(readRecentEvents);
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState(-1);
  const rootRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const search = useGlobalSearch(query);
  useExitGhost(rootRef, true);

  const typed = query.trim() !== '';
  const ready = searchable(search.settled) && typed;
  const hits = useMemo(() => (ready ? flattenSearch(search.data, { isAdmin }) : []), [ready, search.data, isAdmin]);

  const sections = useMemo(() => {
    const list: Section[] = [];
    if (!typed) {
      list.push({
        key: 'recent',
        title: t('search.recent'),
        icon: History,
        rows: recent.map((event) => ({ key: `recent:${event.id}`, href: `/events/${event.id}`, kind: 'recent', event }))
      });
      for (const { group, title } of ACTION_GROUPS) {
        list.push({ key: group, title: t(title), rows: actions.filter((action) => action.group === group).map(actionRow) });
      }
    } else {
      list.push({ key: 'actions', title: t('search.actions'), rows: matchActions(actions, query).slice(0, MOST_ACTIONS).map(actionRow) });
      for (const group of SEARCH_GROUPS) {
        list.push({
          key: group,
          title: t(`search.group_${group}`),
          icon: GROUP_ICON[group],
          rows: hits.filter((hit) => hit.group === group).map((hit) => ({ key: hit.key, href: hit.href, kind: 'hit', hit }))
        });
      }
    }
    return list.filter((section) => section.rows.length > 0);
  }, [typed, query, actions, recent, hits, t]);
  const rows = useMemo(() => sections.flatMap((section) => section.rows), [sections]);
  // The same lines keep the choice; a different list starts at its first line that leads somewhere
  const signature = rows.map((row) => row.key).join('|');
  useEffect(() => {
    setSelected(moveSelection(rows, -1, 1));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signature]);

  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    inputRef.current?.focus();
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = '';
      if (opener?.isConnected) opener.focus({ preventScroll: true });
    };
  }, []);

  useEffect(() => {
    listRef.current?.querySelector('[data-selected="true"]')?.scrollIntoView({ block: 'nearest', behavior: 'instant' });
  }, [selected]);

  const go = (row: Row | undefined) => {
    if (!row?.href) return;
    onClose();
    if (row.kind === 'action') row.action.run();
    else navigate(row.href);
  };

  const onKeyDown = (event: React.KeyboardEvent) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      onClose();
    } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      setSelected((current) => moveSelection(rows, current, event.key === 'ArrowDown' ? 1 : -1));
    } else if (event.key === 'Enter' && !event.nativeEvent.isComposing) {
      // The close button and the phone and email links keep their own Enter
      if (event.target !== inputRef.current) return;
      event.preventDefault();
      go(rows[selected]);
    }
  };

  const departmentName = (id?: string | null) => {
    const department = (departments ?? []).find((item) => item.id === id);
    return department ? deptName(department) : '';
  };

  const content = (row: Row): ReactNode => {
    if (row.kind === 'action') {
      const Icon = row.action.icon;
      return (
        <>
          <span
            className={cn(
              'flex h-8 w-8 shrink-0 items-center justify-center rounded-lg',
              row.action.group === 'create' ? 'bg-gold-100 text-gold-800 dark:bg-gold-950/60 dark:text-gold-300' : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
            )}
          >
            <Icon className="h-4 w-4" />
          </span>
          <span className="min-w-0 flex-1 self-center truncate text-sm font-semibold text-slate-800 dark:text-slate-100">{row.action.label}</span>
          {row.action.external && <ExternalLink className="h-3.5 w-3.5 shrink-0 self-center text-slate-400" />}
        </>
      );
    }
    if (row.kind === 'recent') {
      return (
        <>
          <span aria-hidden="true" className="h-8 w-1 shrink-0 rounded-full" style={{ backgroundColor: toneOf(row.event.color).solid }} />
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-semibold text-slate-800 dark:text-slate-100">{row.event.name}</span>
            <span className="block truncate text-xs text-slate-500 dark:text-slate-400">{formatDate(row.event.date, lang, 'EEE d MMM yyyy')} · {row.event.campus}</span>
          </span>
        </>
      );
    }
    const { hit } = row;
    const facts = [
      hit.date ? formatDate(hit.date, lang, 'd MMM yyyy') : '',
      hit.context ?? '',
      departmentName(hit.departmentId),
      hit.campus ?? ''
    ].filter(Boolean);
    return (
      <div className="min-w-0 flex-1">
        <p className="flex items-center gap-2 truncate text-sm font-semibold text-slate-800 dark:text-slate-100">
          <span className="truncate">{hit.title}</span>
          {hit.archived && (
            <span className="inline-flex shrink-0 items-center gap-1 rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-500 dark:bg-slate-800 dark:text-slate-300">
              <FolderArchive className="h-3 w-3" /> {t('search.archived')}
            </span>
          )}
        </p>
        {facts.length > 0 && <p className="truncate text-xs text-slate-500 dark:text-slate-400">{facts.join(' · ')}</p>}
        {(hit.phone || hit.email) && (
          <p className="mt-0.5 flex flex-wrap gap-x-3 text-xs">
            {hit.phone && (
              <a
                href={`tel:${hit.phone.replace(/\s+/g, '')}`}
                onClick={(event) => event.stopPropagation()}
                className="inline-flex items-center gap-1 text-navy-700 hover:underline dark:text-gold-300"
              >
                <Phone className="h-3 w-3" /> {hit.phone}
              </a>
            )}
            {hit.email && (
              <a
                href={`mailto:${hit.email}`}
                onClick={(event) => event.stopPropagation()}
                className="inline-flex items-center gap-1 break-all text-navy-700 hover:underline dark:text-gold-300"
              >
                <Mail className="h-3 w-3" /> {hit.email}
              </a>
            )}
          </p>
        )}
      </div>
    );
  };

  /** What to say under the matching actions when the search itself has nothing */
  const note = !typed
    ? null
    : !ready
      ? t('search.hint')
      : search.isError || search.fetchStatus === 'paused'
        ? t(search.isError ? 'errors.loadFailed' : 'errors.offline')
        : hits.length === 0 && !search.isFetching && !search.waiting
          ? t('search.none')
          : null;

  return createPortal(
    <div ref={rootRef} className="fixed inset-0 z-50 flex items-start justify-center p-2 pt-[8vh] sm:p-4 sm:pt-[12vh]" onKeyDown={onKeyDown}>
      <div data-scrim className="absolute inset-0 animate-fade-in bg-navy-950/60 backdrop-blur-sm" onClick={onClose} />
      <div
        role="dialog"
        aria-modal="true"
        aria-label={t('search.button')}
        data-panel="dialog"
        className="relative z-10 flex max-h-[80vh] w-full max-w-2xl animate-dialog-in flex-col overflow-hidden rounded-2xl bg-white shadow-2xl dark:bg-slate-900 dark:ring-1 dark:ring-white/10"
      >
        <div className="flex items-center gap-3 border-b border-slate-100 px-4 py-3 dark:border-slate-800">
          {search.isFetching || (typed && search.waiting) ? (
            <Loader2 className="h-5 w-5 shrink-0 animate-spin text-slate-400" />
          ) : (
            <Search className="h-5 w-5 shrink-0 text-slate-400" />
          )}
          <input
            ref={inputRef}
            type="text"
            role="combobox"
            aria-expanded="true"
            aria-autocomplete="list"
            enterKeyHint="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={t('search.placeholder')}
            aria-label={t('search.placeholder')}
            aria-controls="global-search-results"
            aria-activedescendant={selected >= 0 && rows[selected] ? `search-hit-${selected}` : undefined}
            className="min-w-0 flex-1 bg-transparent text-base text-slate-800 placeholder:text-slate-400 focus:outline-none dark:text-slate-100"
            autoComplete="off"
            spellCheck={false}
          />
          <button
            type="button"
            onClick={onClose}
            className="-mr-1 shrink-0 rounded-lg p-2 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-navy-500 dark:hover:bg-slate-800 dark:focus-visible:ring-gold-400"
            aria-label={t('common.close')}
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div ref={listRef} id="global-search-results" role="listbox" aria-label={t('search.findOrDo')} className="flex-1 overflow-y-auto overscroll-contain px-2 py-2">
          {sections.map((section) => (
            <section key={section.key} className="mb-2" data-search-group={section.key} role="group" aria-label={section.title}>
              <h3 className="flex items-center gap-1.5 px-3 pb-1 pt-2 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                {section.icon && <section.icon className="h-3.5 w-3.5" />} {section.title}
              </h3>
              <ul>
                {section.rows.map((row) => {
                  const index = rows.indexOf(row);
                  const isSelected = index === selected;
                  return (
                    <li
                      key={row.key}
                      id={`search-hit-${index}`}
                      role="option"
                      aria-selected={isSelected}
                      data-selected={isSelected}
                      onMouseMove={() => row.href && setSelected(index)}
                      onClick={() => go(row)}
                      className={cn(
                        'flex min-w-0 items-start gap-3 rounded-xl px-3 py-2',
                        row.href ? 'cursor-pointer' : 'cursor-default',
                        isSelected ? 'bg-navy-50 dark:bg-navy-900/60' : row.href && 'hover:bg-slate-50 dark:hover:bg-slate-800/60'
                      )}
                    >
                      {content(row)}
                      {isSelected && row.href && <CornerDownLeft className="h-4 w-4 shrink-0 self-center text-slate-400" />}
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
          {note && <p className={cn('px-3 text-center text-sm text-slate-500 dark:text-slate-400', sections.length > 0 ? 'py-3' : 'py-8')}>{note}</p>}
        </div>

        <p className="hidden border-t border-slate-100 px-4 py-2 text-[11px] text-slate-500 dark:border-slate-800 dark:text-slate-400 sm:block">{t('search.keys')}</p>
      </div>
    </div>,
    document.body
  );
}
