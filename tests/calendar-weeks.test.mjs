import test from 'node:test';
import assert from 'node:assert/strict';
import { buildCalendarDays } from '../src/lib/calendarDays.ts';
import { weekSlots } from '../src/lib/calendarWeeks.ts';
import { shiftDay } from '../src/lib/eventDays.ts';

const MONDAY = '2026-12-21';
const week = (from = MONDAY) => Array.from({ length: 7 }, (_, i) => shiftDay(from, i));
const event = (id, event_date, end_date = null, more = {}) => ({ id, name: id, event_date, end_date, status: 'scheduled', ...more });
const session = (id, event_id, session_date, start = null) => ({
  id, event_id, title: id, session_date, start_time: start && `${session_date}T${start}:00+07:00`, end_time: null
});
const layout = (events, sessions = [], from = MONDAY, visible) => {
  const days = week(from);
  return weekSlots(days, buildCalendarDays(events, sessions, days[0], days[6]), visible);
};
/** Each day as its lines: a name with its span where it starts, "=" where it goes on, "." where nothing is */
const draw = (days) => days.map(({ slots, more }) =>
  slots.map((slot) => (slot === null ? '.' : slot === 'covered' ? '=' : `${slot.entry.event.id}${slot.span > 1 ? slot.span : ''}`)).join(' ') + (more ? ` +${more}` : '')
);

test('an empty week has seven days and no lines', () => {
  const days = layout([]);
  assert.deepEqual(days.map((d) => d.day), week());
  assert.ok(days.every((d) => d.slots.length === 0 && d.more === 0));
});

test('an event of several days is one bar on one line', () => {
  assert.deepEqual(draw(layout([event('a', '2026-12-23', '2026-12-25')])), ['.', '.', 'a3', '=', '=', '.', '.']);
});

test('a bar over the weekend is split into one bar per week, and knows it goes on', () => {
  const long = [event('a', '2026-12-25', '2026-12-29')];
  const first = layout(long);
  const second = layout(long, [], shiftDay(MONDAY, 7));
  assert.deepEqual(draw(first), ['.', '.', '.', '.', 'a3', '=', '=']);
  assert.deepEqual(draw(second), ['a2', '=', '.', '.', '.', '.', '.']);
  const [a, b] = [first[4].slots[0], second[0].slots[0]];
  assert.deepEqual([a.fromBefore, a.toAfter, b.fromBefore, b.toAfter], [false, true, true, false]);
});

test('bars that overlap take a line each, the earlier and then the longer one on top', () => {
  assert.deepEqual(
    draw(layout([event('late', '2026-12-23', '2026-12-24'), event('short', '2026-12-22', '2026-12-23'), event('long', '2026-12-22', '2026-12-25')])),
    ['. . .', 'long4 short2 .', '= = late2', '= . =', '= . .', '. . .', '. . .']
  );
});

test('one-day events fill the free lines beside a bar, in the order they happen', () => {
  const days = layout(
    [event('bar', '2026-12-23', '2026-12-25'), event('b', '2026-12-24'), event('a', '2026-12-24'), event('mon', '2026-12-21')],
    [session('s1', 'b', '2026-12-24', '08:00'), session('s2', 'a', '2026-12-24', '13:00')]
  );
  assert.deepEqual(draw(days), ['mon . .', '. . .', 'bar3 . .', '= b a', '= . .', '. . .', '. . .']);
});

test('a setup day is an entry of its own, beside the bar it belongs to', () => {
  const days = layout([event('a', '2026-12-24', '2026-12-25')], [session('setup', 'a', '2026-12-23', '13:00')]);
  assert.deepEqual(draw(days), ['.', '.', 'a', 'a2', '=', '.', '.']);
  assert.equal(days[2].slots[0].entry.kind, 'prep');
});

test('what does not fit is counted on every day it covers', () => {
  const events = [event('a', '2026-12-23', '2026-12-24'), event('b', '2026-12-23', '2026-12-24'), event('c', '2026-12-23', '2026-12-24'), event('d', '2026-12-24')];
  assert.deepEqual(draw(layout(events, [], MONDAY, 2)), ['. .', '. .', 'a2 b2 +1', '= = +2', '. .', '. .', '. .']);
  // Nothing is lost: what is shown and what is counted make up the day
  for (const day of layout(events, [], MONDAY, 2)) {
    const shown = day.slots.filter(Boolean).length;
    const all = events.filter((e) => day.day >= e.event_date && day.day <= (e.end_date ?? e.event_date)).length;
    assert.equal(shown + day.more, all);
  }
});
