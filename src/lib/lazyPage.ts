import { createElement, lazy, useState, type ComponentType, type ReactElement } from 'react';
import { parseAttempt, type ReloadAttempt } from './appVersion';
import { recoverFile, type Surroundings } from './pageFiles';

const ATTEMPT_KEY = 'hs-file-reload';

const browser: Surroundings = {
  fetcher: (...args) => fetch(...args),
  lastAttempt: () => {
    try {
      return parseAttempt(window.sessionStorage.getItem(ATTEMPT_KEY));
    } catch {
      return null;
    }
  },
  remember: (attempt: ReloadAttempt) => {
    try {
      window.sessionStorage.setItem(ATTEMPT_KEY, JSON.stringify(attempt));
      return true;
    } catch {
      return false;
    }
  },
  reload: () => window.location.reload(),
  pause: () =>
    new Promise((resolve) => {
      window.setTimeout(resolve, 5_000);
      window.addEventListener('online', resolve, { once: true });
    }),
  now: () => Date.now()
};

export interface LazyPage<P extends object> {
  (props: P): ReactElement;
  /** Fetch it now, so that it is there when it is needed */
  preload: () => Promise<unknown>;
}

/**
 * A component whose code is fetched when it is first needed. Put a <Suspense>
 * around it for the time until then. Once fetched it appears at once, without
 * a flash of that waiting state.
 */
export function lazyPage<P extends object>(load: () => Promise<ComponentType<P>>): LazyPage<P> {
  let ready: ComponentType<P> | null = null;
  let loading: Promise<ComponentType<P>> | null = null;
  const fetchPage = async () => (ready = await load());
  const preload = () => {
    loading ??= fetchPage().catch((error) => {
      loading = null;
      throw error;
    });
    return loading;
  };
  const Waiting = lazy(async () => ({
    default: await preload().catch((error) => {
      if (import.meta.env.DEV) throw error;
      return recoverFile(error, fetchPage, browser);
    })
  }));
  function Page(props: P) {
    // Decided once, so that the page is not started afresh when its code arrives
    const [Component] = useState<ComponentType<P>>(() => ready ?? (Waiting as unknown as ComponentType<P>));
    return createElement(Component, props);
  }
  Page.preload = preload;
  return Page;
}

interface Connection {
  saveData?: boolean;
  effectiveType?: string;
}

/**
 * Fetches more pages one by one while the browser has nothing else to do, so
 * that opening them takes no time. Not for people who save data or have a very
 * slow connection.
 */
export function preloadQuietly(pages: Array<{ preload: () => Promise<unknown> }>, afterMs = 2_000): () => void {
  const connection = (navigator as Navigator & { connection?: Connection }).connection;
  if (connection?.saveData || connection?.effectiveType?.includes('2g')) return () => undefined;
  let stopped = false;
  const timer = window.setTimeout(async () => {
    for (const page of pages) {
      await new Promise<unknown>((resolve) => (window.requestIdleCallback ? window.requestIdleCallback(resolve, { timeout: 2_000 }) : window.setTimeout(resolve, 200)));
      if (stopped) return;
      // One that fails now is fetched again when it is opened
      await page.preload().catch(() => undefined);
    }
  }, afterMs);
  return () => {
    stopped = true;
    window.clearTimeout(timer);
  };
}
