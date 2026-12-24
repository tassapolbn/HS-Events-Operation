import { Link } from 'react-router-dom';
import { ArrowRight, MonitorPlay } from 'lucide-react';
import { useLanguage } from '../i18n';
import { BrandBackdrop } from '../components/layout/BrandBackdrop';
import { CAMPUSES, CAMPUS_NAMES } from '../lib/constants';

/** Public landing that lets a viewer pick which campus board to open. */
export function DisplayPickerPage() {
  const { t } = useLanguage();
  return (
    <BrandBackdrop>
      <div className="w-full max-w-2xl">
        <header className="animate-page-in text-center">
          <img
            src="/brand/logo-landscape-dark.png" width={960} height={239} decoding="async"
            alt="HeadStart International School"
            className="mx-auto h-16 w-auto object-contain sm:h-20"
          />
          <p className="mt-3 text-[0.7rem] font-bold uppercase tracking-[0.3em] text-gold-400">
            {t('display.boardTitle')}
          </p>
          <h1 className="mt-1 text-2xl font-black tracking-tight text-white">{t('display.pickCampus')}</h1>
        </header>

        <div className="mt-8 grid gap-4 sm:grid-cols-2">
          {CAMPUSES.map((code, i) => (
            <Link
              key={code}
              to={`/display/${code.toLowerCase()}`}
              className="group flex animate-page-in flex-col gap-4 rounded-3xl border border-white/15 bg-navy-800/80 p-6 shadow-[0_24px_50px_-28px_rgba(0,0,0,0.8)] transition-[transform,background-color,border-color] duration-200 ease-snap hover:-translate-y-1 hover:border-gold-400/70 hover:bg-navy-700/90 focus:outline-none focus-visible:ring-2 focus-visible:ring-gold-400 focus-visible:ring-offset-2 focus-visible:ring-offset-navy-950"
              style={{ animationDelay: `${90 + i * 60}ms` }}
            >
              <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gold-400/20 text-gold-300 transition-colors duration-200 group-hover:bg-gold-400 group-hover:text-navy-900">
                <MonitorPlay aria-hidden="true" className="h-6 w-6" />
              </span>
              <span>
                <span className="block text-[0.7rem] font-bold uppercase tracking-[0.2em] text-gold-400">{code}</span>
                <span className="mt-1 block text-xl font-extrabold text-white">{CAMPUS_NAMES[code]}</span>
              </span>
              <span className="mt-auto inline-flex items-center gap-1.5 text-sm font-bold text-white/85 transition-colors group-hover:text-gold-300">
                {t('display.openBoard')} <ArrowRight aria-hidden="true" className="h-4 w-4 transition-transform group-hover:translate-x-1" />
              </span>
            </Link>
          ))}
        </div>
      </div>
    </BrandBackdrop>
  );
}
