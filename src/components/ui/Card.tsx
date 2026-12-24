import { Link, type LinkProps } from 'react-router-dom';
import { cn } from '../../lib/utils';

interface CardProps {
  className?: string;
  children: React.ReactNode;
  onClick?: () => void;
  style?: React.CSSProperties;
  /** Lifts under the pointer. For cards that lead somewhere, together with a CardLink inside. */
  interactive?: boolean;
}

const lifting =
  'relative transition-[transform,box-shadow,border-color,opacity] duration-200 ease-snap hover:-translate-y-0.5 hover:border-slate-300 hover:shadow-lift active:translate-y-0 dark:hover:border-slate-700';

export function Card({ className, children, onClick, style, interactive }: CardProps) {
  return (
    <div
      onClick={onClick}
      style={style}
      className={cn(
        'rounded-2xl border border-slate-200/80 bg-white shadow-card dark:border-slate-800 dark:bg-slate-900',
        (interactive || onClick) && lifting,
        onClick && 'cursor-pointer',
        className
      )}
    >
      {children}
    </div>
  );
}

/**
 * The whole card opens this link. It goes on the title inside a `relative`
 * card, so the keyboard, a middle click and "open in new tab" all work.
 * Anything else that can be pressed inside the card needs `relative z-10`.
 */
export function CardLink({ className, children, ...props }: LinkProps) {
  return (
    <Link
      {...props}
      className={cn(
        'after:absolute after:inset-0 after:rounded-[inherit] focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-inset focus-visible:after:ring-navy-500 dark:focus-visible:after:ring-gold-400',
        className
      )}
    >
      {children}
    </Link>
  );
}

export function CardHeader({ className, children, onClick }: { className?: string; children: React.ReactNode; onClick?: () => void }) {
  return (
    <div
      onClick={onClick}
      className={cn('flex items-center justify-between gap-3 border-b border-slate-100 px-5 py-4 dark:border-slate-800', className)}
    >
      {children}
    </div>
  );
}

export function CardTitle({ className, children }: { className?: string; children: React.ReactNode }) {
  return <h3 className={cn('text-sm font-semibold text-slate-800 dark:text-slate-100', className)}>{children}</h3>;
}

export function CardBody({ className, children }: { className?: string; children: React.ReactNode }) {
  return <div className={cn('px-5 py-4', className)}>{children}</div>;
}
