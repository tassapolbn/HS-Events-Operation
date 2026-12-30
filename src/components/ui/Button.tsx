import { forwardRef, type ButtonHTMLAttributes } from 'react';
import { Link, type LinkProps } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import { cn } from '../../lib/utils';

/** `stage` is for buttons on the navy panel, in light and dark alike */
type Variant = 'primary' | 'gold' | 'outline' | 'ghost' | 'danger' | 'stage';
type Size = 'sm' | 'md' | 'lg';

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: Size;
  loading?: boolean;
}

const variants: Record<Variant, string> = {
  primary:
    'bg-navy-800 text-white hover:bg-navy-700 focus-visible:ring-navy-500 focus-visible:ring-offset-2 ' +
    'dark:bg-navy-500 dark:hover:bg-navy-600',
  gold:
    'bg-gold-400 font-semibold text-navy-900 hover:bg-gold-300 focus-visible:ring-gold-400 focus-visible:ring-offset-2',
  outline:
    'border border-slate-300 bg-white text-slate-700 hover:border-slate-400 hover:bg-slate-50 focus-visible:ring-navy-500 focus-visible:ring-offset-2 ' +
    'dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:border-slate-600 dark:hover:bg-slate-800',
  ghost:
    'text-slate-600 hover:bg-slate-100 hover:text-slate-900 focus-visible:ring-navy-500 focus-visible:ring-offset-2 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white',
  danger:
    'bg-red-600 text-white hover:bg-red-700 focus-visible:ring-red-500 focus-visible:ring-offset-2',
  stage: 'bg-white/10 text-white ring-1 ring-inset ring-white/15 hover:bg-white/20 focus-visible:ring-2 focus-visible:ring-gold-300'
};

const sizes: Record<Size, string> = {
  sm: 'h-8 px-3 text-xs gap-1.5',
  md: 'h-10 px-4 text-sm gap-2',
  lg: 'h-11 px-6 text-base gap-2'
};

const look = (variant: Variant, size: Size, className?: string) =>
  cn(
    'inline-flex items-center justify-center whitespace-nowrap rounded-xl font-medium',
    'transition-[transform,background-color,border-color,box-shadow,color] duration-150 active:scale-[0.97]',
    'focus-visible:outline-none focus-visible:ring-2 dark:focus-visible:ring-offset-slate-950',
    'disabled:pointer-events-none disabled:opacity-50',
    // A fingertip needs more height than a mouse pointer
    '[@media(pointer:coarse)]:min-h-10',
    variants[variant],
    sizes[size],
    className
  );

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = 'primary', size = 'md', loading = false, className, children, disabled, ...props },
  ref
) {
  return (
    <button
      ref={ref}
      disabled={disabled || loading}
      className={look(variant, size, className)}
      {...props}
    >
      {loading && <Loader2 className="h-4 w-4 animate-spin" />}
      {children}
    </button>
  );
});

interface LinkButtonProps extends LinkProps {
  variant?: Variant;
  size?: Size;
}

/** A link that looks like a button. A button inside a link would be two stops for the keyboard. */
export function LinkButton({ variant = 'primary', size = 'md', className, ...props }: LinkButtonProps) {
  return <Link className={look(variant, size, className)} {...props} />;
}
