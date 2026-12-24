/**
 * Getting hold of a part of the app that would not load.
 *
 * Every page is a file of its own. Two things can keep one away: a weak
 * connection, and a new release, which takes the old files off the site while
 * people still have the old app open. Loading the whole page again solves both,
 * so that is done for them: as soon as the site answers, and not twice in a
 * row, so that a file that is truly broken does not reload the page for ever.
 *
 * No React here, so the rules can be tested on their own.
 */
import { fetchLiveBuild, type ReloadAttempt } from './appVersion.ts';

/** A reload for the same release this short a time ago did not help */
export const TRY_AGAIN_MS = 60_000;

export type Repair = 'wait' | 'reload' | 'give-up';

export function repairFor({ live, lastAttempt, now }: { live: string | null; lastAttempt: ReloadAttempt | null; now: number }): Repair {
  // Nobody answers: reloading now would only show the browser's own error page
  if (!live) return 'wait';
  if (lastAttempt && lastAttempt.build === live && now - lastAttempt.at < TRY_AGAIN_MS) return 'give-up';
  return 'reload';
}

/** The file an import failed on, when the browser names it */
export function fileOf(error: unknown): string | null {
  const message = error instanceof Error ? error.message : String(error ?? '');
  return /https?:\/\/[^\s'"]+\/assets\/[^\s'"]+\.js/.exec(message)?.[0] ?? null;
}

/** What the recovery needs from the browser */
export interface Surroundings {
  fetcher: typeof fetch;
  lastAttempt: () => ReloadAttempt | null;
  /** False when the browser will not remember it: then nothing would stop a second reload */
  remember: (attempt: ReloadAttempt) => boolean;
  reload: () => void;
  /** A moment, or until the connection is back */
  pause: () => Promise<unknown>;
  now: () => number;
}

export async function recoverFile<T>(error: unknown, load: () => Promise<T>, around: Surroundings): Promise<T> {
  // The site answers with its start page for a file that is gone, and the
  // browser may keep that answer for a year. Asking afresh replaces it.
  const file = fileOf(error);
  if (file) await around.fetcher(file, { cache: 'reload' }).catch(() => undefined);
  for (;;) {
    try {
      return await load();
    } catch {
      // Still not there. Some browsers do not even ask twice for a file that failed.
    }
    const live = await fetchLiveBuild(around.fetcher);
    const repair = repairFor({ live, lastAttempt: around.lastAttempt(), now: around.now() });
    if (repair === 'wait') {
      await around.pause();
      continue;
    }
    if (repair === 'give-up' || !around.remember({ build: live!, at: around.now() })) throw error;
    around.reload();
    // The page is about to go; what it shows stays until then
    return new Promise<T>(() => undefined);
  }
}
