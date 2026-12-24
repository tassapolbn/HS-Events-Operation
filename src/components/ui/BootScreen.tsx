import { useEffect } from 'react';
import { useLanguage } from '../../i18n';

/** The start screen that index.html draws before any code has arrived */
const drawnByPage = () => document.getElementById('boot');

export const removeBootScreen = () => drawnByPage()?.remove();

/** Goes beside the first real thing on the screen: the start screen has done its work */
export function BootDone() {
  useEffect(removeBootScreen, []);
  return null;
}

/** The same drawing once the page's own is gone, for the rare wait later on */
export function BootScreen() {
  const { t } = useLanguage();
  if (drawnByPage()) return null;
  return (
    <div role="status" className="flex min-h-screen animate-fade-in flex-col items-center justify-center">
      <svg className="boot-mark" viewBox="0 0 100 100" aria-hidden="true">
        <path d="M66 10C42 24 27 46 33 88" />
        <path d="M34 10C58 24 73 46 67 88" />
      </svg>
      <span className="sr-only">{t('common.loading')}</span>
    </div>
  );
}
