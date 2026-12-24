/**
 * Telling "there is nothing" from "it could not be read". No React or Supabase
 * here, so the rules can be tested on their own.
 */

/** The record does not exist any more, so trying again is no use */
export const isGone = (error: unknown): boolean => (error as { code?: string } | null)?.code === 'PGRST116';

/**
 * Nothing to show, because reading failed or there is no connection to read
 * with. It stays true while the next try runs, so a wall screen does not
 * change back and forth between two pictures.
 */
export const cannotLoad = (query: { data: unknown; errorUpdateCount: number; fetchStatus: string }): boolean =>
  query.data === undefined && (query.errorUpdateCount > 0 || query.fetchStatus === 'paused');

const RETRY_MS = 15_000;

/** For a board: a failed read is tried again by itself, because nobody may be near a wall screen to press refresh */
export const retryFailed = (query: { state: { status: string } }): number | false => (query.state.status === 'error' ? RETRY_MS : false);
