/**
 * One week of the month view: which line of its cell each entry sits on.
 *
 * An event that runs over several days is one bar, on the same line of every
 * day it covers. Bars take the upper lines, the longest of those that start
 * together first; one-day events and setup days fill what is left, in the
 * order they happen. What does not fit is counted.
 */
import type { CalendarEntry } from './calendarDays';

export interface WeekSlot {
  entry: CalendarEntry;
  /** Days it covers from here to its end, or to the last day of the week */
  span: number;
  /** The event was already running before this week */
  fromBefore: boolean;
  /** The event goes on after this week */
  toAfter: boolean;
}

export interface WeekDay {
  day: string;
  /** Top to bottom: what starts here, 'covered' by a bar from an earlier day, or nothing. Equally long for every day of the week. */
  slots: Array<WeekSlot | 'covered' | null>;
  /** Entries of this day that did not fit */
  more: number;
}

interface Placed {
  slot: WeekSlot;
  start: number;
  lane: number;
}

export function weekSlots(days: string[], entriesByDay: Map<string, CalendarEntry[]>, visible = 3): WeekDay[] {
  const taken: boolean[][] = days.map(() => []);
  const placed: Placed[] = [];
  const place = (slot: WeekSlot, start: number) => {
    let lane = 0;
    while (taken.slice(start, start + slot.span).some((day) => day[lane])) lane += 1;
    for (let i = start; i < start + slot.span; i++) taken[i][lane] = true;
    placed.push({ slot, start, lane });
  };

  const bars = new Map<string, { slot: WeekSlot; start: number }>();
  days.forEach((day, i) => {
    for (const entry of entriesByDay.get(day) ?? []) {
      if (entry.kind !== 'event' || entry.dayCount === 1) continue;
      const bar = bars.get(entry.event.id);
      if (!bar) {
        bars.set(entry.event.id, {
          start: i,
          slot: { entry, span: 1, fromBefore: entry.dayIndex > 1, toAfter: entry.dayIndex < entry.dayCount }
        });
      } else {
        bar.slot.span = i - bar.start + 1;
        bar.slot.toAfter = entry.dayIndex < entry.dayCount;
      }
    }
  });
  // Stable: bars that start together and are equally long keep the order of the day
  [...bars.values()].sort((a, b) => a.start - b.start || b.slot.span - a.slot.span).forEach((bar) => place(bar.slot, bar.start));

  days.forEach((day, i) => {
    for (const entry of entriesByDay.get(day) ?? []) {
      if (entry.kind === 'event' && entry.dayCount > 1) continue;
      place({ entry, span: 1, fromBefore: false, toAfter: false }, i);
    }
  });

  const lanes = Math.min(visible, Math.max(0, ...taken.map((day) => day.length)));
  return days.map((day, i) => {
    const slots: WeekDay['slots'] = Array.from({ length: lanes }, () => null);
    let more = 0;
    for (const { slot, start, lane } of placed) {
      if (i < start || i >= start + slot.span) continue;
      if (lane >= lanes) more += 1;
      else slots[lane] = i === start ? slot : 'covered';
    }
    return { day, slots, more };
  });
}
