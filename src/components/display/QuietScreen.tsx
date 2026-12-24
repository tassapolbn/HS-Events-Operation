import { useLanguage } from '../../i18n';
import { Ribbons } from '../ui/Ribbons';

/**
 * The presentation screen while there is nothing to show: a calm picture in
 * the school's colours instead of an empty page, and the promise that new work
 * appears without anybody touching the screen. `hint` says something else.
 */
export function QuietScreen({ message, hint }: { message: string; hint?: string }) {
  const { lang } = useLanguage();
  return (
    <section
      role="status"
      className="relative isolate flex min-h-[65vh] animate-page-in flex-col items-center justify-center overflow-hidden rounded-3xl bg-gradient-to-br from-navy-700 to-navy-950 px-6 py-12 text-center text-white"
    >
      <Ribbons draw />
      <img src="/brand/logo-square-dark.png" width={243} height={192} decoding="async" alt="" className="h-28 w-auto object-contain sm:h-36" />
      <p className="mt-8 max-w-3xl text-balance text-3xl font-bold leading-snug sm:text-5xl sm:leading-snug">{message}</p>
      <p className="mt-3 text-balance text-lg text-white/80 sm:text-2xl">
        {hint ?? (lang === 'th' ? 'เมื่อมีงานใหม่ จะขึ้นที่จอนี้เอง' : 'New work appears here by itself')}
      </p>
    </section>
  );
}
