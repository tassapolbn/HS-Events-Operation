import { useEffect, useRef, useState } from 'react';
import { Wifi, WifiOff } from 'lucide-react';
import { useOnline } from '../../hooks/useOnline';
import { useLanguage } from '../../i18n';
import { cn } from '../../lib/utils';

/** Long enough to read two words */
const BACK_MS = 3000;

/**
 * Under the top bar while the device has no connection, so that nobody works
 * on without knowing it. A short word when it is back, then it goes.
 */
export function ConnectionBar() {
  const { t } = useLanguage();
  const online = useOnline();
  const [justBack, setJustBack] = useState(false);
  const before = useRef(online);
  useEffect(() => {
    if (before.current === online) return;
    before.current = online;
    setJustBack(online);
    if (!online) return;
    const timer = window.setTimeout(() => setJustBack(false), BACK_MS);
    return () => window.clearTimeout(timer);
  }, [online]);

  const Icon = online ? Wifi : WifiOff;
  return (
    // On a phone it stays in view; on a wide screen the event's own header sits there
    <div role="status" className="no-print max-md:sticky max-md:top-16 max-md:z-[15]">
      {(!online || justBack) && (
        <p
          key={online ? 'back' : 'lost'}
          className={cn(
            'flex animate-fade-in items-center justify-center gap-2 px-4 py-2 text-[0.8125rem] leading-snug text-white',
            online ? 'bg-emerald-700' : 'bg-slate-700'
          )}
        >
          <Icon aria-hidden="true" className="h-4 w-4 shrink-0" />
          <span>
            <strong className="font-bold">{t(online ? 'errors.backOnline' : 'errors.offline')}</strong>
            {!online && <> · {t('errors.offlineHint')}</>}
          </span>
        </p>
      )}
    </div>
  );
}
