import type { InputHTMLAttributes } from 'react';
import { Search } from 'lucide-react';
import { cn } from '../../lib/utils';

interface SearchFieldProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'type' | 'aria-label' | 'placeholder' | 'onChange'> {
  label: string;
  onChange: (value: string) => void;
}

/** The search box at the top of a list */
export function SearchField({ label, onChange, className, ...props }: SearchFieldProps) {
  return (
    <div className={cn('relative', className)}>
      <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
      <input
        type="search"
        placeholder={label}
        aria-label={label}
        onChange={(event) => onChange(event.target.value)}
        className="h-10 w-full rounded-xl border border-slate-300 bg-white pl-9 pr-3 text-base transition-[border-color,box-shadow] duration-150 placeholder:text-slate-500 hover:border-slate-400 focus:border-navy-500 focus:outline-none focus:ring-4 focus:ring-navy-500/15 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:placeholder:text-slate-400 dark:hover:border-slate-600 dark:focus:border-gold-400 dark:focus:ring-gold-400/20 sm:text-sm"
        {...props}
      />
    </div>
  );
}
