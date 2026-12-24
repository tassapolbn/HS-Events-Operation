import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { CalendarDays, Globe, Inbox, MonitorPlay, RefreshCw, Search, Settings2, X } from 'lucide-react';
import { useLanguage } from '../../i18n';
import { departmentIcon } from '../../lib/constants';
import { activeRequestTotal } from '../../lib/requestAlerts';
import { cn, formatDate, readableTextColor } from '../../lib/utils';
import type { DisplayDepartment } from '../../types';
import type { LiveStatus } from '../../lib/displayLive';
import type { AutoScrollCycle } from '../../hooks/useAutoScroll';
import { useIdle } from '../../hooks/useIdle';
import { useMediaQuery } from '../../hooks/useMediaQuery';
import { Ribbons } from '../ui/Ribbons';
import { Segmented } from '../ui/Segmented';

export type DisplayTab = 'events' | 'requests';
export type DisplayScale = 'small' | 'medium' | 'large' | 'xlarge';
const SCALES: DisplayScale[] = ['small', 'medium', 'large', 'xlarge'];
const BOARD_NAME_KEY = 'eventops.display.myName';

function readName(): string {
  try { return localStorage.getItem(BOARD_NAME_KEY) ?? ''; } catch { return ''; }
}

/** The parent keys each new wait; pausing freezes the actual in-flight width. */
function CountdownFill({ intervalMs, paused }: AutoScrollCycle) {
  const fillRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const fill = fillRef.current;
    if (!fill) return;
    if (paused) {
      const width = fill.getBoundingClientRect().width;
      fill.style.transition = 'none';
      fill.style.width = `${width}px`;
      return;
    }
    fill.style.transition = 'none';
    fill.style.width = '0%';
    void fill.offsetWidth;
    const frame = window.requestAnimationFrame(() => {
      fill.style.transition = `width ${intervalMs}ms linear`;
      fill.style.width = '100%';
    });
    return () => window.cancelAnimationFrame(frame);
  }, [intervalMs, paused]);
  return <div aria-hidden className="fixed inset-x-0 top-0 z-50 h-[3px] bg-slate-200 motion-reduce:hidden"><div ref={fillRef} className={cn('h-full', paused ? 'bg-slate-400' : 'bg-gold-400')} style={{ width: 0 }} /></div>;
}

function PresentationCountdown({ cycle }: { cycle: AutoScrollCycle }) {
  const reduced = useMediaQuery('(prefers-reduced-motion: reduce)');
  return reduced ? null : <CountdownFill key={cycle.cycleStart} {...cycle} />;
}

/** A department to choose, in the row under the search */
const chip = 'flex min-h-11 shrink-0 items-center gap-2 rounded-xl border text-sm transition-[background-color,border-color,color,transform] duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-navy-500 active:scale-[0.97]';

/** A button on the navy header */
const control = 'flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-xl bg-white/10 px-3 font-semibold transition-[background-color,transform] duration-200 hover:bg-white/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold-300 active:scale-95';

interface DisplayShellProps {
  tab: DisplayTab;
  onTabChange: (tab: DisplayTab) => void;
  scale: DisplayScale;
  onScaleChange: (scale: DisplayScale) => void;
  departments: DisplayDepartment[];
  openCounts?: Record<string, number>;
  requestCounts?: Record<string, number>;
  selectedDepartmentId: string;
  onSelectDepartment: (id: string) => void;
  onRefresh: () => void;
  refreshing?: boolean;
  updatedAt?: Date | null;
  /** Whether the board is receiving changes as they happen */
  live?: LiveStatus;
  canEdit?: boolean;
  presenting?: boolean;
  autoScroll?: AutoScrollCycle;
  className?: string;
  onTogglePresentation?: () => void;
  campusName?: string;
  search: string;
  onSearch: (value: string) => void;
  children: ReactNode;
}

export function DisplayShell({ tab, onTabChange, scale, onScaleChange, departments, openCounts = {}, requestCounts = {}, selectedDepartmentId, onSelectDepartment, onRefresh, refreshing, updatedAt, live, campusName, search, onSearch, presenting = false, autoScroll, className, onTogglePresentation, children }: DisplayShellProps) {
  const { t, lang, setLang, deptName } = useLanguage();
  const [now, setNow] = useState(new Date());
  const [settings, setSettings] = useState(false);
  const [myName, setMyName] = useState(readName);
  // Refresh the saved name when opening settings; this box saves the name sent with job ticks.
  useEffect(() => { if (settings) setMyName(readName()); }, [settings]);
  const saveName = () => {
    const name = myName.trim().slice(0, 60);
    setMyName(name);
    try { localStorage.setItem(BOARD_NAME_KEY, name); } catch { /* Shared displays may block storage. */ }
  };
  useEffect(() => { setNow(new Date()); const timer = setInterval(() => setNow(new Date()), presenting ? 5_000 : 60_000); return () => clearInterval(timer); }, [presenting]);
  // On a wall screen the buttons and the mouse arrow step aside until somebody comes near them
  const idle = useIdle(presenting && !settings);

  /**
   * The bar with the search and the departments stays at the top while the work
   * scrolls. On a phone, or any low screen, only its row of departments stays:
   * the whole bar would cover a quarter of the work.
   */
  const lowScreen = useMediaQuery('(max-width: 767px), (max-height: 500px)');
  const stickyRef = useRef<HTMLDivElement>(null);
  const chipsRef = useRef<HTMLDivElement>(null);
  const [pinned, setPinned] = useState({ height: 0, hidden: 0 });
  useEffect(() => {
    const node = stickyRef.current;
    if (presenting || !node || typeof ResizeObserver === 'undefined') { setPinned({ height: 0, hidden: 0 }); return; }
    const measure = () => {
      const height = Math.round(node.getBoundingClientRect().height);
      const hidden = lowScreen && chipsRef.current ? Math.max(0, chipsRef.current.offsetTop - 8) : 0;
      setPinned((before) => (before.height === height && before.hidden === hidden ? before : { height, hidden }));
    };
    const observer = new ResizeObserver(measure);
    measure();
    observer.observe(node);
    return () => observer.disconnect();
  }, [presenting, selectedDepartmentId, lowScreen]);

  // On a phone the search waits behind its button, so that the work starts higher up
  const [searchOpen, setSearchOpen] = useState(false);
  const searchInput = useRef<HTMLInputElement>(null);
  const showSearch = searchOpen || search !== '';
  const toggleSearch = () => {
    if (showSearch) {
      setSearchOpen(false);
      onSearch('');
      return;
    }
    // The keyboard of a phone only opens for a field that is there before the tap is over
    flushSync(() => setSearchOpen(true));
    searchInput.current?.focus();
  };

  // The chosen department is brought into view in its row, without moving the page
  useEffect(() => {
    const row = chipsRef.current;
    const chip = row?.querySelector<HTMLElement>('[aria-pressed="true"]');
    if (!row || !chip || row.scrollWidth <= row.clientWidth) return;
    row.scrollTo({
      left: chip.offsetLeft - (row.clientWidth - chip.offsetWidth) / 2,
      behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth'
    });
  }, [selectedDepartmentId, departments.length, presenting]);

  const th = lang === 'th';
  const totalOpen = Object.values(openCounts).reduce((sum, count) => sum + count, 0);
  const requestCount = activeRequestTotal(requestCounts, selectedDepartmentId);
  const requestLabel = (count: number) => th ? `คำขอที่ยังเปิดอยู่ ${count} รายการ` : `${count} active requests`;
  const countLabel = (name: string, count: number, requests: number) => `${name}, ${count} ${th ? 'งานวันนี้' : 'jobs today'}${requests > 0 ? `, ${requestLabel(requests)}` : ''}`;
  const requestBadge = (count: number, active = false) => count > 0 && <span aria-hidden className={cn('inline-flex items-center gap-1 rounded-full px-1.5 text-xs font-extrabold tabular-nums', active ? 'bg-white/25' : 'bg-amber-100 text-amber-950')}><Inbox className="h-3 w-3" />{count}</span>;
  const countBadge = (count: number, active = false) => count > 0 && <span aria-hidden className={cn('ml-1 rounded-full px-1.5 text-xs font-extrabold tabular-nums', active ? 'bg-white/25' : 'bg-slate-100 text-slate-700')}>{count}</span>;
  const selectedDepartment = departments.find((dept) => dept.id === selectedDepartmentId);
  const time = (date: Date) => date.toLocaleTimeString('en-GB', { timeZone: 'Asia/Bangkok', hour: '2-digit', minute: '2-digit', hour12: false });
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Bangkok' }).format(now);
  const thailandTime = th ? 'เวลาไทย' : 'Thailand time';

  const liveIndicator = (short = false) => live && (
    <span
      title={th ? 'บอร์ดจะอัปเดตเองทันทีเมื่อทีม Events แก้ไขงาน' : 'The board updates by itself as soon as the Events team makes a change'}
      className={cn('inline-flex items-center gap-1.5 whitespace-nowrap font-semibold', live === 'offline' && 'text-amber-300')}
    >
      <span aria-hidden className={cn('h-2 w-2 rounded-full', live === 'live' ? 'bg-emerald-400' : live === 'offline' ? 'bg-amber-400' : 'bg-slate-400')} />
      {live === 'live' ? (th ? (short ? 'สด' : 'อัปเดตสด') : 'Live') : live === 'offline' ? (th ? 'กำลังเชื่อมต่อใหม่…' : 'Reconnecting…') : (th ? 'กำลังเชื่อมต่อ…' : 'Connecting…')}
    </span>
  );

  const presentWord = presenting ? (th ? 'ออก' : 'Exit') : (th ? 'นำเสนอ' : 'Present');
  const present = () => {
    setSettings(false);
    onTogglePresentation?.();
  };

  return <div className={cn('support-board min-h-screen bg-[#f3f6fa] text-slate-800', idle && 'cursor-none', className)} style={{ '--board-sticky-top': `${pinned.height - pinned.hidden}px` } as CSSProperties}>
    {presenting && autoScroll && <PresentationCountdown cycle={autoScroll} />}
    <header
      className="relative isolate overflow-hidden border-b-4 border-gold-400 bg-[#003057] text-white"
      style={{ backgroundImage: 'radial-gradient(110% 260% at 100% 0%, #0e4c7c 0%, #003057 50%, #00243f 100%)' }}
    >
      <Ribbons draw />
      <div className="mx-auto flex max-w-[1600px] flex-wrap items-center justify-between gap-x-4 gap-y-3 px-4 py-2.5 sm:px-6 sm:py-4">
        <div className="flex min-w-0 items-center gap-3 max-sm:flex-1 sm:gap-5">
          <img src="/brand/logo-square-dark.png" width={243} height={192} decoding="async" alt="HeadStart" className="h-11 w-11 shrink-0 object-contain sm:h-12 sm:w-12" />
          <div className="min-w-0">
            <p className="text-xs font-semibold uppercase tracking-widest text-gold-400 max-sm:hidden">{th ? 'บอร์ดปฏิบัติงาน' : 'Operations board'}</p>
            <h1 className="text-base font-bold leading-snug sm:text-2xl">{campusName || t('display.boardTitle')}</h1>
            {!presenting && <p className="flex flex-wrap items-center gap-x-2 text-xs leading-snug text-white/80 sm:hidden">{liveIndicator(true)}{updatedAt && <span className="whitespace-nowrap tabular-nums">{th ? 'อัปเดต' : 'Updated'} {time(updatedAt)}</span>}</p>}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 max-sm:contents">
          {presenting ? (
            // At the edge, so it does not stand beside a gap once the buttons have faded
            <div className="order-1 flex items-center gap-x-5 gap-y-1 text-right text-sm leading-snug text-white/80 max-sm:w-full max-sm:flex-row-reverse max-sm:justify-end max-sm:text-left sm:ml-3">
              <p>{th ? `วัน${formatDate(today, lang, "EEEE'ที่' d MMMM yyyy")}` : formatDate(today, lang, 'EEEE d MMMM yyyy')}<span className="flex items-center gap-3 text-xs sm:justify-end">{liveIndicator()}{thailandTime}</span></p>
              <p className="text-3xl font-black tabular-nums leading-none tracking-tight text-white sm:text-4xl">{time(now)}</p>
            </div>
          ) : (
            <div className="mr-3 text-right text-xs leading-snug text-white/80 max-sm:hidden">
              <p className="hidden text-sm lg:block">{now.toLocaleDateString(th ? 'th-TH' : 'en-GB', { timeZone: 'Asia/Bangkok', day: 'numeric', month: 'long', year: 'numeric' })} · {thailandTime}</p>
              <p className="flex flex-col gap-x-3 max-lg:items-end lg:mt-1 lg:flex-row lg:justify-end">{liveIndicator()}{updatedAt && <span className="whitespace-nowrap tabular-nums">{t('display.updated')} {time(updatedAt)}</span>}</p>
            </div>
          )}
          <div className={cn('flex items-center gap-2 transition-opacity duration-500', idle && 'pointer-events-none opacity-0')}>
            {/* On a phone, presenting and refreshing are in the settings, so the header is one row */}
            <button type="button" onClick={present} aria-pressed={presenting} aria-label={presentWord} title={presenting ? undefined : presentWord} className={cn(control, !presenting && 'max-sm:hidden')}>{presenting ? <X className="h-5 w-5" /> : <MonitorPlay className="h-5 w-5" />}<span className={cn('hidden', presenting ? 'sm:inline' : 'lg:inline')}>{presentWord}</span></button>
            <button type="button" onClick={() => setLang(th ? 'en' : 'th')} className={control}><Globe aria-hidden className="h-4 w-4 max-sm:hidden" />{th ? 'EN' : 'ไทย'}</button>
            <button type="button" onClick={() => setSettings(!settings)} aria-expanded={settings} aria-controls="board-settings" aria-label={th ? 'ตั้งค่าบอร์ด' : 'Board settings'} className={cn(control, settings && 'bg-white/25')}><Settings2 className="h-5 w-5" /></button>
            <button type="button" onClick={onRefresh} disabled={refreshing} aria-label={t('display.refresh')} className={cn(control, 'disabled:opacity-60 max-sm:hidden')}><RefreshCw className={cn('h-5 w-5', refreshing && 'animate-spin')} /></button>
          </div>
        </div>
        {settings && <div id="board-settings" className="flex w-full animate-page-in flex-wrap items-end gap-x-6 gap-y-3 border-t border-white/15 pt-3 max-sm:order-2 max-sm:pb-1">
          <div className="flex w-full gap-2 sm:hidden">
            {!presenting && <button type="button" onClick={present} className={cn(control, 'flex-1')}><MonitorPlay aria-hidden className="h-5 w-5" />{presentWord}</button>}
            <button type="button" onClick={onRefresh} disabled={refreshing} className={cn(control, 'flex-1 disabled:opacity-60')}><RefreshCw aria-hidden className={cn('h-5 w-5', refreshing && 'animate-spin')} />{t('display.refresh')}</button>
          </div>
          <div className="min-w-0 max-w-full text-sm font-semibold max-sm:w-full">
            <p className="mb-2">{th ? 'ขนาดตัวอักษร' : 'Text size'}</p>
            <Segmented look="stage" size="lg" stretch="phone" value={scale} onChange={onScaleChange} label={th ? 'ขนาดตัวอักษร' : 'Text size'} options={SCALES.map(size => ({ value: size, label: t(`displaySize.${size}`) }))} />
          </div>
          <label className="flex w-full flex-col gap-2 text-sm font-semibold sm:max-w-sm">
            {th ? 'ชื่อของฉันในเครื่องนี้' : 'My name on this device'}
            <input type="text" value={myName} maxLength={60} onChange={event => setMyName(event.target.value)} onBlur={saveName} onKeyDown={event => {
              if (event.key === 'Enter' && !event.nativeEvent.isComposing) { event.preventDefault(); saveName(); }
            }} className="min-h-12 rounded-xl border border-white/30 bg-white px-3 text-base text-navy-900 outline-none focus:ring-2 focus:ring-gold-400" />
          </label>
        </div>}
      </div>
    </header>
    {!presenting && <div ref={stickyRef} data-board-sticky className="sticky z-20 border-b border-slate-200 bg-white/95 shadow-sm backdrop-blur transition-[border-color] duration-200" style={{ top: -pinned.hidden, ...(selectedDepartment ? { borderBottomWidth: 4, borderBottomColor: selectedDepartment.color } : {}) }}>
      <div className="mx-auto max-w-[1600px] space-y-2.5 px-4 py-2.5 sm:px-6">
        <div className="flex flex-wrap gap-2.5">
          <Segmented
            value={tab}
            onChange={onTabChange}
            size="lg"
            stretch="phone"
            fit
            iconsFrom="xs"
            label={t('display.chooseView')}
            className="max-sm:min-w-0 max-sm:flex-1"
            options={[
              { value: 'events', label: t('nav.events'), icon: CalendarDays },
              {
                value: 'requests',
                label: t('nav.requests'),
                shortLabel: th ? undefined : 'Requests',
                icon: Inbox,
                count: requestCount > 0 ? requestCount : undefined,
                alert: true,
                ariaLabel: requestCount > 0 ? `${t('nav.requests')}, ${requestLabel(requestCount)}` : undefined
              }
            ]}
          />
          <button
            type="button"
            onClick={toggleSearch}
            aria-expanded={showSearch}
            aria-controls="board-search"
            aria-label={showSearch ? (th ? 'ปิดการค้นหา' : 'Close search') : (th ? 'ค้นหางาน' : 'Search work')}
            className={cn(
              'flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border transition-[background-color,border-color,color,transform] duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-navy-500 active:scale-95 sm:hidden',
              showSearch ? 'border-navy-200 bg-navy-50 text-navy-800' : 'border-slate-200 bg-slate-50 text-slate-600'
            )}
          >
            {showSearch ? <X aria-hidden className="h-5 w-5" /> : <Search aria-hidden className="h-5 w-5" />}
          </button>
          <div id="board-search" className={cn('relative max-sm:w-full max-sm:animate-page-in sm:flex-1', !showSearch && 'max-sm:hidden')}>
            <Search aria-hidden className="pointer-events-none absolute left-3 top-3.5 h-5 w-5 text-slate-400" />
            <input ref={searchInput} type="search" value={search} onChange={e => onSearch(e.target.value)} aria-label={th ? 'ค้นหางาน' : 'Search work'} placeholder={th ? 'ค้นหาชื่องาน สถานที่ ผู้รับผิดชอบ หรือแผนก' : 'Search jobs, locations, staff or departments'} className="min-h-12 w-full rounded-xl border border-slate-300 bg-slate-50 pl-10 pr-12 text-base outline-none transition-[border-color,background-color,box-shadow] duration-200 focus:border-navy-600 focus:bg-white focus:ring-2 focus:ring-navy-100 [&::-webkit-search-cancel-button]:appearance-none" />
            {search && <button type="button" onClick={() => onSearch('')} aria-label={th ? 'ล้างคำค้น' : 'Clear search'} className="absolute right-1 top-1 flex h-10 w-10 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100"><X className="h-4 w-4" /></button>}
          </div>
        </div>
        <div ref={chipsRef} className="relative flex gap-2 overflow-x-auto max-md:swipe-line max-md:pr-7 md:pb-0.5" aria-label={t('common.department')}>
          <button type="button" aria-pressed={!selectedDepartmentId} aria-label={countLabel(t('display.allDepartments'), totalOpen, activeRequestTotal(requestCounts))} onClick={() => onSelectDepartment('')} className={cn(chip, 'px-4 font-bold', !selectedDepartmentId ? 'border-gold-400 bg-gold-50 text-navy-900' : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50')}>{t('display.allDepartments')}{countBadge(totalOpen)}{requestBadge(activeRequestTotal(requestCounts))}</button>
          {departments.map(dept => {const Icon=departmentIcon(dept.icon);const active=selectedDepartmentId===dept.id;return <button type="button" key={dept.id} aria-pressed={active} aria-label={countLabel(deptName(dept), openCounts[dept.id] ?? 0, requestCounts[dept.id] ?? 0)} onClick={() => onSelectDepartment(active ? '' : dept.id)} className={cn(chip, 'px-3 font-semibold', !active && 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50')} style={active ? { backgroundColor: dept.color, color: readableTextColor(dept.color), borderColor: dept.color } : undefined}><Icon className="h-4 w-4" style={{color:active ? 'currentColor' : dept.color}} />{deptName(dept)}{countBadge(openCounts[dept.id] ?? 0, active)}{requestBadge(requestCounts[dept.id] ?? 0, active)}</button>;})}
        </div>
      </div>
    </div>}
    <main data-board-main className="mx-auto max-w-[1600px] px-4 py-4 sm:px-6 sm:py-5">
      {children}
    </main>
  </div>;
}
