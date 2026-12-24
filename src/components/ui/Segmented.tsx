import { useRef, type KeyboardEvent } from 'react';
import type { LucideIcon } from 'lucide-react';
import { useSlidingIndicator } from '../../hooks/useSlidingIndicator';
import { cn } from '../../lib/utils';

export interface SegmentedOption<T extends string> {
  value: T;
  label: string;
  /** Shown instead on phones, when the label is long */
  shortLabel?: string;
  icon?: LucideIcon;
  count?: number;
  /** The count is something waiting for an answer, so it shows in amber */
  alert?: boolean;
  /** Colour of the highlight while this option is chosen */
  tone?: 'navy' | 'green';
  title?: string;
  /** Said instead of the label, when the label alone is not enough */
  ariaLabel?: string;
}

interface SegmentedProps<T extends string> {
  value: T;
  onChange: (value: T) => void;
  options: SegmentedOption<T>[];
  /** What the choice is about, for screen readers */
  label: string;
  /** solid: a navy highlight (gold in the dark). soft: a white one, for a quieter switch. stage: on a navy panel */
  look?: 'solid' | 'soft' | 'stage';
  size?: 'sm' | 'md' | 'lg';
  /** The options are tabs of one panel rather than settings */
  tabs?: boolean;
  /** The options share the full width; 'phone': only below 640 px */
  stretch?: boolean | 'phone';
  /** While they share the width, a longer label gets more of it instead of being cut */
  fit?: boolean;
  /** Hide the icons on phones, where the words need the room; 'xs': only on the narrowest ones */
  iconsFrom?: 'always' | 'xs' | 'sm';
  className?: string;
}

const heights = {
  // On touch screens even the small one is 40 px, track included
  sm: 'h-7 px-2 text-xs sm:px-2.5 [@media(pointer:coarse)]:h-8',
  md: 'h-8 px-3 text-sm',
  lg: 'h-10 px-4 text-sm sm:text-base'
};

/** One switch for the whole app: the highlight slides to what was chosen. */
export function Segmented<T extends string>({
  value,
  onChange,
  options,
  label,
  look = 'solid',
  size = 'md',
  tabs = false,
  stretch = false,
  fit = false,
  iconsFrom = 'always',
  className
}: SegmentedProps<T>) {
  const track = useRef<HTMLDivElement>(null);
  const { style, glide } = useSlidingIndicator(track);
  const chosen = options.find((option) => option.value === value);

  const moveWithArrows = (event: KeyboardEvent<HTMLDivElement>) => {
    const step = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;
    if (!tabs || !step) return;
    event.preventDefault();
    const index = options.findIndex((option) => option.value === value);
    const next = options[(index + step + options.length) % options.length];
    onChange(next.value);
    track.current?.querySelector<HTMLButtonElement>(`[data-value="${next.value}"]`)?.focus();
  };

  return (
    <div
      ref={track}
      role={tabs ? 'tablist' : 'group'}
      aria-label={label}
      onKeyDown={moveWithArrows}
      className={cn(
        'relative isolate max-w-full rounded-xl p-1',
        stretch === 'phone' ? 'flex w-full sm:inline-flex sm:w-auto' : stretch ? 'flex w-full' : 'inline-flex',
        look === 'solid' ? 'bg-slate-200/60 dark:bg-slate-800/80' : look === 'stage' ? 'bg-white/10 ring-1 ring-inset ring-white/10' : 'bg-slate-100 dark:bg-slate-800',
        className
      )}
    >
      <span
        aria-hidden="true"
        style={style}
        className={cn(
          'absolute left-0 top-0 -z-10 rounded-lg',
          glide && 'transition-[transform,width,background-color] duration-300 ease-snap',
          look === 'soft'
            ? 'bg-white shadow-sm ring-1 ring-black/5 dark:bg-slate-600 dark:ring-white/10'
            : look === 'stage'
              ? 'bg-gold-400 shadow-sm'
              : chosen?.tone === 'green'
                ? 'bg-emerald-600 shadow-sm'
                : 'bg-navy-800 shadow-sm dark:bg-gold-400'
        )}
      />
      {options.map((option) => {
        const active = option.value === value;
        const Icon = option.icon;
        return (
          <button
            key={option.value}
            type="button"
            role={tabs ? 'tab' : undefined}
            aria-selected={tabs ? active : undefined}
            aria-pressed={tabs ? undefined : active}
            aria-label={option.ariaLabel}
            tabIndex={tabs && !active ? -1 : undefined}
            data-active={active}
            data-value={option.value}
            title={option.title}
            onClick={() => onChange(option.value)}
            className={cn(
              'relative inline-flex min-w-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg font-bold transition-[color,transform] duration-200 active:scale-[0.97]',
              // The whole height of the track can be pressed, not only the pill
              "before:absolute before:-inset-y-1 before:inset-x-0 before:content-['']",
              'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-navy-500 focus-visible:ring-offset-1 dark:focus-visible:ring-gold-300 dark:focus-visible:ring-offset-slate-900',
              heights[size],
              stretch && (fit ? 'flex-auto' : 'flex-1'),
              stretch === 'phone' && 'sm:flex-none',
              active
                ? look === 'soft'
                  ? 'text-navy-800 dark:text-white'
                  : look === 'stage'
                    ? 'text-navy-950'
                    : option.tone === 'green'
                      ? 'text-white'
                      : 'text-white dark:text-navy-950'
                : look === 'stage'
                  ? 'text-white/85 hover:text-white'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
            )}
          >
            {Icon && <Icon aria-hidden="true" className={cn('h-4 w-4 shrink-0', iconsFrom === 'sm' && 'max-sm:hidden', iconsFrom === 'xs' && 'max-[379px]:hidden')} />}
            {option.shortLabel && <span className="truncate sm:hidden">{option.shortLabel}</span>}
            <span className={cn('truncate', option.shortLabel && 'max-sm:hidden')}>{option.label}</span>
            {option.count !== undefined && (
              <span
                className={cn(
                  'inline-flex min-w-[1.4em] items-center justify-center rounded-full px-1.5 text-[0.7em] font-bold tabular-nums leading-[1.6]',
                  option.alert
                    ? 'bg-amber-100 text-amber-950 dark:bg-amber-300'
                    : active && look !== 'soft'
                      ? 'bg-white/25'
                      : 'bg-slate-300/60 text-slate-700 dark:bg-slate-700 dark:text-slate-200',
                  !option.alert && active && look === 'solid' && option.tone !== 'green' && 'dark:bg-navy-950/15'
                )}
              >
                {option.count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
