import { useLanguage } from '../../i18n';
import { dayColor } from '../../lib/dayColors';
import { cn, formatDate } from '../../lib/utils';

/**
 * A leaf of the calendar in the colour of its weekday, the same colours as on
 * the display board. Decoration: the date is always written out beside it.
 */
export function DateTile({ day, size = 'md', className }: { day: string; size?: 'sm' | 'md'; className?: string }) {
  const { lang } = useLanguage();
  const color = dayColor(day);
  const small = size === 'sm';
  return (
    <span
      aria-hidden="true"
      className={cn(
        'flex shrink-0 flex-col self-start overflow-hidden text-center shadow-sm ring-1 ring-inset ring-black/10',
        small ? 'w-11 rounded-lg' : 'w-14 rounded-xl',
        className
      )}
      style={{ backgroundImage: `linear-gradient(160deg, ${color.solid} 0%, ${color.deep} 100%)`, color: color.onSolid }}
    >
      <span className={cn('bg-black/15 font-bold leading-tight', small ? 'py-0.5 text-[10px]' : 'py-0.5 text-[11px]')}>{formatDate(day, lang, 'MMM')}</span>
      <span className={cn('font-extrabold tabular-nums leading-none', small ? 'pt-1 text-base' : 'pt-1.5 text-[1.375rem]')}>{formatDate(day, lang, 'd')}</span>
      <span className={cn('font-semibold leading-tight', small ? 'pb-1 pt-0.5 text-[10px]' : 'pb-1.5 pt-1 text-[11px]')}>{formatDate(day, lang, 'EEE')}</span>
    </span>
  );
}
