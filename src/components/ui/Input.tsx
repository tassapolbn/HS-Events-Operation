import { forwardRef, useId, useState, type InputHTMLAttributes, type KeyboardEvent, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react';
import { ArrowBigUpDash, ChevronDown, Eye, EyeOff } from 'lucide-react';
import { useLanguage } from '../../i18n';
import { cn } from '../../lib/utils';

// 16 px on phones: anything smaller and an iPhone zooms the page in when the field is tapped
const baseField =
  'w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-base text-slate-800 placeholder:text-slate-400 sm:text-sm ' +
  'transition-[border-color,box-shadow] duration-150 hover:border-slate-400 ' +
  'focus:border-navy-500 focus:outline-none focus:ring-4 focus:ring-navy-500/15 ' +
  'disabled:cursor-not-allowed disabled:border-slate-200 disabled:bg-slate-50 disabled:text-slate-500 ' +
  'dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:placeholder:text-slate-500 dark:hover:border-slate-600 ' +
  'dark:focus:border-gold-400 dark:focus:ring-gold-400/20 dark:disabled:border-slate-800 dark:disabled:bg-slate-800';

interface FieldWrapperProps {
  htmlFor?: string;
  label?: string;
  error?: string;
  required?: boolean;
  hint?: string;
  children: React.ReactNode;
  className?: string;
}

export function FieldWrapper({ label, error, required, hint, children, className, htmlFor }: FieldWrapperProps) {
  return (
    <div className={cn('space-y-1.5', className)}>
      {label && (
        <label htmlFor={htmlFor} className="block text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
          {label}
          {required && <span className="ml-0.5 text-red-500">*</span>}
        </label>
      )}
      {children}
      {hint && !error && <p className="text-xs text-slate-500 dark:text-slate-400">{hint}</p>}
      {error && <p className="animate-fade-in text-xs font-medium text-red-600 dark:text-red-400">{error}</p>}
    </div>
  );
}

interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  error?: string;
  hint?: string;
}

/** Lets people check what they typed instead of trying the password again */
function PasswordEye({ shown, onToggle, controls }: { shown: boolean; onToggle: () => void; controls: string }) {
  const { t } = useLanguage();
  const Icon = shown ? EyeOff : Eye;
  const label = shown ? t('auth.hidePassword') : t('auth.showPassword');
  return (
    <button
      type="button"
      // The field keeps the focus, and with it the phone's keyboard
      onMouseDown={(e) => e.preventDefault()}
      onClick={onToggle}
      aria-label={label}
      title={label}
      aria-pressed={shown}
      aria-controls={controls}
      className="absolute right-0 top-0 flex h-[2.625rem] w-11 items-center justify-center rounded-r-xl text-slate-500 dark:text-slate-400 sm:h-[2.375rem] transition-colors hover:text-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-navy-500 dark:hover:text-slate-200 dark:focus-visible:ring-gold-400"
    >
      <Icon className="h-4 w-4" />
    </button>
  );
}

export const Input = forwardRef<HTMLInputElement, InputProps>(function Input(
  { label, error, hint, required, className, type, ...props },
  ref
) {
  const { t } = useLanguage();
  const generatedId = useId();
  const id = props.id ?? generatedId;
  const [shown, setShown] = useState(false);
  const [capsLock, setCapsLock] = useState(false);
  const password = type === 'password';
  const watchCapsLock = (event: KeyboardEvent<HTMLInputElement>) => setCapsLock(event.getModifierState('CapsLock'));
  const field = (
    <input
      ref={ref}
      id={id}
      type={password && shown ? 'text' : type}
      aria-invalid={!!error}
      required={required}
      className={cn(baseField, password && 'pr-11', error && 'border-red-400')}
      {...props}
      {...(password && {
        onKeyDown: (event: KeyboardEvent<HTMLInputElement>) => { watchCapsLock(event); props.onKeyDown?.(event); },
        onKeyUp: (event: KeyboardEvent<HTMLInputElement>) => { watchCapsLock(event); props.onKeyUp?.(event); }
      })}
    />
  );
  return (
    <FieldWrapper htmlFor={id} label={label} error={error} required={required} hint={hint} className={className}>
      {password ? (
        <div className="relative">
          {field}
          <PasswordEye shown={shown} onToggle={() => setShown((value) => !value)} controls={id} />
          {capsLock && (
            <p role="status" className="mt-1.5 flex animate-fade-in items-center gap-1.5 text-xs font-semibold text-amber-700 dark:text-amber-300">
              <ArrowBigUpDash aria-hidden="true" className="h-4 w-4" /> {t('auth.capsLock')}
            </p>
          )}
        </div>
      ) : (
        field
      )}
    </FieldWrapper>
  );
});

interface TextareaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  label?: string;
  error?: string;
  hint?: string;
}

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaProps>(function Textarea(
  { label, error, hint, required, className, ...props },
  ref
) {
  const generatedId = useId();
  const id = props.id ?? generatedId;
  return (
    <FieldWrapper htmlFor={id} label={label} error={error} required={required} hint={hint} className={className}>
      <textarea ref={ref} id={id} aria-invalid={!!error} required={required} className={cn(baseField, 'min-h-[90px]', error && 'border-red-400')} {...props} />
    </FieldWrapper>
  );
});

interface SelectProps extends SelectHTMLAttributes<HTMLSelectElement> {
  label?: string;
  error?: string;
  hint?: string;
}

export const Select = forwardRef<HTMLSelectElement, SelectProps>(function Select(
  { label, error, hint, required, className, children, ...props },
  ref
) {
  const generatedId = useId();
  const id = props.id ?? generatedId;
  return (
    <FieldWrapper htmlFor={id} label={label} error={error} required={required} hint={hint} className={className}>
      <div className="relative">
        <select
          ref={ref}
          id={id}
          aria-invalid={!!error}
          required={required}
          className={cn(baseField, 'peer cursor-pointer appearance-none truncate pr-9', error && 'border-red-400')}
          {...props}
        >
          {children}
        </select>
        <ChevronDown
          aria-hidden="true"
          className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400 peer-disabled:opacity-40"
        />
      </div>
    </FieldWrapper>
  );
});
