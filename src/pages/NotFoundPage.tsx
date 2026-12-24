import { Compass } from 'lucide-react';
import { useLanguage } from '../i18n';
import { LinkButton } from '../components/ui/Button';

export function NotFoundPage() {
  const { t } = useLanguage();
  return (
    <div className="flex animate-page-in flex-col items-center justify-center px-4 py-24 text-center">
      <div className="relative flex h-20 w-20 items-center justify-center rounded-full bg-navy-50 dark:bg-slate-800">
        {/* The same stretch of gold ribbon as on an empty list */}
        <svg viewBox="0 0 64 64" fill="none" aria-hidden="true" className="absolute inset-0 h-full w-full -rotate-45">
          <circle cx="32" cy="32" r="30.5" stroke="#f0b323" strokeWidth="3" strokeLinecap="round" pathLength={100} strokeDasharray="28 100" />
        </svg>
        <Compass aria-hidden="true" className="h-9 w-9 text-navy-600 dark:text-navy-200" />
      </div>
      <h1 className="mt-4 text-2xl font-extrabold tracking-tight text-navy-800 dark:text-white">{t('errors.notFound')}</h1>
      <p className="mt-2 max-w-sm text-sm text-slate-500 dark:text-slate-400">{t('errors.notFoundText')}</p>
      <LinkButton to="/" className="mt-6" variant="gold">{t('errors.goHome')}</LinkButton>
    </div>
  );
}
