import { useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  BookUser, Building2, CalendarDays, CalendarPlus, ClipboardList, FolderArchive, Globe, Inbox, LayoutDashboard, LayoutTemplate,
  MonitorPlay, Moon, Send, Sun, UsersRound, type LucideIcon
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useTheme } from '../contexts/ThemeContext';
import { useLanguage } from '../i18n';
import type { QuickAction } from '../lib/quickActions';

export interface AppAction extends QuickAction {
  icon: LucideIcon;
  /** Opens in a new tab */
  external?: boolean;
  run: () => void;
}

/** What this person may do from the search box: the same rules as the menu */
export function useQuickActions(): AppAction[] {
  const { t, lang, setLang } = useLanguage();
  const { theme, toggleTheme } = useTheme();
  const { isAdmin, isEventsTeam, profile } = useAuth();
  const navigate = useNavigate();
  const inDepartment = !!profile?.department_id;

  return useMemo(() => {
    const go = (path: string) => () => navigate(path);
    const openBoard = (path: string) => () => {
      window.open(path, '_blank', 'noopener');
    };
    const actions: Array<AppAction | false> = [
      isEventsTeam && { id: 'new-event', group: 'create', icon: CalendarPlus, label: t('dashboard.quickCreateEvent'), keywords: 'create new add event สร้าง เพิ่ม กิจกรรม อีเวนท์ งานใหม่', run: go('/events/new') },
      isEventsTeam && { id: 'new-request', group: 'create', icon: Send, label: t('dashboard.quickCreateRequest'), keywords: 'create new add request department สร้าง เพิ่ม คำขอ แจ้งงาน แผนก', run: go('/requests/new') },
      { id: 'dashboard', group: 'go', icon: LayoutDashboard, label: t('nav.dashboard'), keywords: 'dashboard home today หน้าแรก วันนี้ แดชบอร์ด', run: go('/') },
      { id: 'events', group: 'go', icon: ClipboardList, label: t('nav.events'), keywords: 'events list กิจกรรม อีเวนท์', run: go('/events') },
      { id: 'requests', group: 'go', icon: Inbox, label: t('nav.requests'), keywords: 'requests department คำขอ แจ้งงาน แผนก', run: go('/requests') },
      { id: 'calendar', group: 'go', icon: CalendarDays, label: t('nav.calendar'), keywords: 'calendar month week ปฏิทิน เดือน สัปดาห์', run: go('/calendar') },
      { id: 'contacts', group: 'go', icon: BookUser, label: t('nav.contacts'), keywords: 'contacts phone people ผู้ติดต่อ เบอร์โทร รายชื่อ', run: go('/contacts') },
      isEventsTeam && { id: 'templates', group: 'go', icon: LayoutTemplate, label: t('nav.templates'), keywords: 'templates เทมเพลต แม่แบบ', run: go('/templates') },
      isEventsTeam && { id: 'archive', group: 'go', icon: FolderArchive, label: t('nav.archive'), keywords: 'archive old past เก็บถาวร งานเก่า', run: go('/archive') },
      inDepartment && { id: 'my-department', group: 'go', icon: Building2, label: t('nav.myDepartment'), keywords: 'my department jobs แผนกของฉัน งานของฉัน', run: go('/my-department') },
      isAdmin && { id: 'users', group: 'go', icon: UsersRound, label: t('nav.users'), keywords: 'users accounts people roles บัญชี ผู้ใช้ สิทธิ์', run: go('/users') },
      { id: 'board-hsc', group: 'go', icon: MonitorPlay, external: true, label: `${t('search.openBoard')} HSC`, keywords: 'display board tv screen chaofah บอร์ด จอ ทีวี เจ้าฟ้า', run: openBoard('/display/hsc') },
      { id: 'board-hsn', group: 'go', icon: MonitorPlay, external: true, label: `${t('search.openBoard')} HSN`, keywords: 'display board tv screen cherngtalay บอร์ด จอ ทีวี เชิงทะเล', run: openBoard('/display/hsn') },
      { id: 'theme', group: 'setting', icon: theme === 'dark' ? Sun : Moon, label: theme === 'dark' ? t('common.lightMode') : t('common.darkMode'), keywords: 'dark light theme mode night โหมด มืด สว่าง ธีม', run: toggleTheme },
      { id: 'language', group: 'setting', icon: Globe, label: t('search.switchLanguage'), keywords: 'language thai english ภาษา ไทย อังกฤษ', run: () => setLang(lang === 'th' ? 'en' : 'th') }
    ];
    return actions.filter((action): action is AppAction => action !== false);
  }, [t, lang, setLang, theme, toggleTheme, isAdmin, isEventsTeam, inDepartment, navigate]);
}
