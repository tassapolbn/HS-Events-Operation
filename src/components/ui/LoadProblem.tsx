import type { ReactNode } from 'react';
import { CloudOff, RotateCw, SearchX, WifiOff } from 'lucide-react';
import { useOnline } from '../../hooks/useOnline';
import { useLanguage } from '../../i18n';
import { Button } from './Button';
import { EmptyState } from './EmptyState';

interface LoadProblemProps {
  onRetry: () => unknown;
  /** It does not exist any more, so there is nothing to try again */
  gone?: boolean;
  /** The way back, for a page about one thing */
  back?: ReactNode;
  /** What the server said, for whoever looks after the app */
  detail?: string;
}

/**
 * In place of something that could not be read, so that a lost connection
 * never looks like an empty list. Without a connection there is nothing to
 * press: the page fills in by itself when it is back.
 */
export function LoadProblem({ onRetry, gone, back, detail }: LoadProblemProps) {
  const { t } = useLanguage();
  const online = useOnline();
  const canRetry = online && !gone;
  return (
    <div role="alert" className="animate-fade-in">
      <EmptyState
        icon={gone ? SearchX : online ? CloudOff : WifiOff}
        message={t(gone ? 'errors.gone' : online ? 'errors.loadFailed' : 'errors.loadOffline')}
        action={
          <>
            {detail && online && <p className="max-w-md break-words text-xs text-slate-500 dark:text-slate-400">{detail}</p>}
            <div className="flex flex-wrap items-center justify-center gap-2 empty:hidden">
              {back}
              {canRetry && <Button onClick={() => void onRetry()}><RotateCw aria-hidden="true" className="h-4 w-4" /> {t('errors.tryAgain')}</Button>}
            </div>
          </>
        }
      />
    </div>
  );
}
