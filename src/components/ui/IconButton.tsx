import { forwardRef, type ButtonHTMLAttributes } from 'react';
import type { LucideIcon } from 'lucide-react';
import { cn } from '../../lib/utils';

interface IconButtonProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'aria-label' | 'title' | 'children'> {
  icon: LucideIcon;
  /** Said by a screen reader, and shown when the pointer rests on it */
  label: string;
  /** What it does when pressed: the colour it takes under the pointer */
  tone?: 'plain' | 'danger' | 'warn' | 'good';
}

const tones = {
  plain:
    'text-slate-500 hover:bg-slate-100 hover:text-navy-700 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-gold-300',
  danger:
    'text-slate-500 hover:bg-red-50 hover:text-red-600 dark:text-slate-400 dark:hover:bg-red-950/50 dark:hover:text-red-400',
  warn:
    'text-slate-500 hover:bg-amber-100 hover:text-amber-800 dark:text-slate-400 dark:hover:bg-amber-950/60 dark:hover:text-amber-300',
  good:
    'text-emerald-600 hover:bg-emerald-100 hover:text-emerald-700 dark:text-emerald-400 dark:hover:bg-emerald-950/60'
};

/** A small button that is only an icon: 36 px for a mouse, 40 px for a fingertip */
export const IconButton = forwardRef<HTMLButtonElement, IconButtonProps>(function IconButton(
  { icon: Icon, label, tone = 'plain', className, type = 'button', ...props },
  ref
) {
  return (
    <button
      ref={ref}
      type={type}
      aria-label={label}
      title={label}
      className={cn(
        'inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg transition-[transform,background-color,color] duration-150 active:scale-[0.94]',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-navy-500 dark:focus-visible:ring-gold-400',
        'disabled:cursor-not-allowed disabled:opacity-30 [@media(pointer:coarse)]:h-10 [@media(pointer:coarse)]:w-10',
        tones[tone],
        className
      )}
      {...props}
    >
      <Icon aria-hidden="true" className="h-4 w-4" />
    </button>
  );
});
