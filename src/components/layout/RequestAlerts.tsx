import { useEffect, useState } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router-dom';
import { Inbox, X } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { useActiveRequestCounts } from '../../hooks/useRequests';
import { useLanguage } from '../../i18n';

const HIDDEN_KEY = 'eventops.hidden-request-alerts';

function readHidden(): string {
  try { return localStorage.getItem(HIDDEN_KEY) ?? ''; } catch { return ''; }
}

export function RequestAlerts() {
  const { profile, isEventsTeam } = useAuth();
  const { t } = useLanguage();
  const { pathname } = useLocation();
  const [searchParams] = useSearchParams();
  // All campuses: a department's work matters wherever it is.
  const { data: counts } = useActiveRequestCounts();
  const [hidden, setHidden] = useState(readHidden);
  const departmentId = profile?.department_id;
  const count = departmentId ? counts?.[departmentId] ?? 0 : 0;
  const signature = `${departmentId}:${count}`;
  useEffect(() => {
    if (counts === undefined || !departmentId || !hidden || hidden === signature) return;
    setHidden('');
    try { localStorage.removeItem(HIDDEN_KEY); } catch { /* Storage may be blocked. */ }
  }, [counts, departmentId, hidden, signature]);

  if (!departmentId || isEventsTeam || count === 0 || hidden === signature ||
    (pathname.replace(/\/$/, '') === '/my-department' && searchParams.get('tab') === 'requests')) return null;

  return (
    <div className="border-b border-amber-200 bg-amber-50 text-amber-950">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-2 px-4 py-2 text-sm lg:px-8">
        <Inbox aria-hidden className="h-4 w-4 shrink-0" />
        <p className="min-w-0 flex-1">{t('requestAlerts.reminder').replace('{count}', String(count))}</p>
        <Link to="/my-department?tab=requests" className="rounded-lg px-2 py-2 font-bold underline">{t('requestAlerts.view')}</Link>
        <button type="button" aria-label={t('requestAlerts.dismiss')} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg hover:bg-amber-100" onClick={() => {
          setHidden(signature);
          try { localStorage.setItem(HIDDEN_KEY, signature); } catch { /* Keep dismissal for this visit. */ }
        }}><X aria-hidden className="h-4 w-4" /></button>
      </div>
    </div>
  );
}
