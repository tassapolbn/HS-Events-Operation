/**
 * The events this person opened last, on this device, for the search box.
 * No React here, so the rules can be tested on their own.
 */

export interface RecentEvent {
  id: string;
  name: string;
  /** First day, yyyy-MM-dd */
  date: string;
  /** The event's own colour */
  color: string;
  campus: string;
}

const KEY = 'eventops.recentEvents';
const MOST = 5;

/** Newest first, each event once, with the name and date it has now */
export function addRecent(list: RecentEvent[], item: RecentEvent, max = MOST): RecentEvent[] {
  return [item, ...list.filter((other) => other.id !== item.id)].slice(0, max);
}

export function removeRecent(list: RecentEvent[], id: string): RecentEvent[] {
  return list.filter((item) => item.id !== id);
}

/** What was saved, or nothing at all when it is not what this version writes */
export function parseRecent(raw: string | null | undefined): RecentEvent[] {
  try {
    const saved: unknown = JSON.parse(raw ?? '[]');
    if (!Array.isArray(saved)) return [];
    return saved
      .filter(
        (item): item is RecentEvent =>
          typeof item === 'object' &&
          item !== null &&
          ['id', 'name', 'date', 'color', 'campus'].every((key) => typeof (item as Record<string, unknown>)[key] === 'string')
      )
      .slice(0, MOST);
  } catch {
    return [];
  }
}

export function readRecentEvents(): RecentEvent[] {
  try {
    return parseRecent(localStorage.getItem(KEY));
  } catch {
    return [];
  }
}

function write(list: RecentEvent[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify(list));
  } catch {
    // Storage can be blocked; the search box then simply has no recent events
  }
}

export function rememberEvent(item: RecentEvent): void {
  write(addRecent(readRecentEvents(), item));
}

/** An event that is gone must not be offered again */
export function forgetEvent(id: string): void {
  const list = readRecentEvents();
  if (list.some((item) => item.id === id)) write(removeRecent(list, id));
}
