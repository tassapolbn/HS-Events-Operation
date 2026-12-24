import { CloudOff, RotateCw } from 'lucide-react';
import { useLanguage } from '../../i18n';
import { Button } from '../ui/Button';
import { EmptyState } from '../ui/EmptyState';
import { QuietScreen } from './QuietScreen';

/**
 * In place of the work when it could not be read. The board tries again by
 * itself (see retryFailed), so a wall screen needs nobody; whoever is standing
 * there need not wait for it.
 */
export function BoardProblem({ presenting, retrying, onRetry }: { presenting: boolean; retrying: boolean; onRetry: () => void }) {
  const { lang } = useLanguage();
  const th = lang === 'th';
  const message = th ? 'โหลดงานไม่สำเร็จ' : 'The work could not be loaded';
  const hint = th ? 'ระบบกำลังลองใหม่ให้เอง' : 'Trying again by itself';
  if (presenting) return <QuietScreen message={message} hint={hint} />;
  return (
    <div role="alert">
      <EmptyState
        icon={CloudOff}
        message={`${message} · ${hint}`}
        action={
          <Button loading={retrying} onClick={onRetry}>
            {!retrying && <RotateCw aria-hidden="true" className="h-4 w-4" />} {th ? 'ลองตอนนี้เลย' : 'Try now'}
          </Button>
        }
      />
    </div>
  );
}
