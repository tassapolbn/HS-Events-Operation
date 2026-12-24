import { test } from 'node:test';
import assert from 'node:assert/strict';
import { eventDistance, eventGroupKey, groupEvents } from '../src/lib/eventGroups.ts';
import { waitLabel } from '../src/lib/waitLabel.ts';
import { activityLink, activityVerb } from '../src/lib/activityLink.ts';

const today = '2026-12-24';
const event = (name, event_date, extra = {}) => ({ name, status: 'scheduled', event_date, end_date: null, event_sessions: [], ...extra });
const on = (...days) => ({ event_sessions: days.map((session_date) => ({ session_date })) });

test('today comes first, then the coming week, then later, and what is over goes last', () => {
  const groups = groupEvents([
    event('Graduation', '2027-01-27'),
    event('Run', '2026-12-28'),
    event('Concert', '2026-12-24', { end_date: '2026-12-25' }),
    event('Fair', '2026-12-10'),
    event('Photo', '2026-12-24'),
    event('Trip', '2026-12-20')
  ], today);
  assert.deepEqual(groups.map((group) => [group.key, group.events.map((item) => item.name)]), [
    ['now', ['Concert', 'Photo']],
    ['week', ['Run']],
    ['later', ['Graduation']],
    ['past', ['Trip', 'Fair']]
  ]);
});

test('a group with nothing in it is left out, and no events give no groups', () => {
  assert.deepEqual(groupEvents([event('Run', '2026-12-28')], today).map((group) => group.key), ['week']);
  assert.deepEqual(groupEvents([], today), []);
});

test('the coming week is seven days, to the day', () => {
  assert.equal(eventGroupKey(event('a', '2026-12-31'), today), 'week');
  assert.equal(eventGroupKey(event('a', '2027-01-01'), today), 'later');
});

test('setup today and pack-up today put an event at the top', () => {
  const setup = event('a', '2026-12-26', on('2026-12-24', '2026-12-26'));
  assert.equal(eventGroupKey(setup, today), 'now');
  assert.deepEqual(eventDistance(setup, today), { kind: 'prep-today', when: 'before' });
  const packUp = event('b', '2026-12-22', { end_date: '2026-12-23', ...on('2026-12-22', '2026-12-24') });
  assert.equal(eventGroupKey(packUp, today), 'now');
  assert.deepEqual(eventDistance(packUp, today), { kind: 'prep-today', when: 'after' });
});

test('an event that has begun and still has a session to come is not over', () => {
  const gap = event('a', '2026-12-22', on('2026-12-22', '2026-12-27'));
  assert.equal(eventGroupKey(gap, today), 'now');
  assert.deepEqual(eventDistance(gap, today), { kind: 'in', days: 3 });
});

test('how far away an event is', () => {
  assert.deepEqual(eventDistance(event('a', today), today), { kind: 'today', day: 1, of: 1 });
  assert.deepEqual(eventDistance(event('a', '2026-12-23', { end_date: '2026-12-25' }), today), { kind: 'today', day: 2, of: 3 });
  assert.deepEqual(eventDistance(event('a', '2026-12-25'), today), { kind: 'in', days: 1 });
  assert.deepEqual(eventDistance(event('a', '2026-12-21'), today), { kind: 'ago', days: 3 });
});

test('the wait is told in the largest units that matter', () => {
  assert.equal(waitLabel(40, 'th'), 'อีก 40 นาที');
  assert.equal(waitLabel(40, 'en'), 'in 40 min');
  assert.equal(waitLabel(120, 'th'), 'อีก 2 ชม.');
  assert.equal(waitLabel(448, 'en'), 'in 7 h 28 min');
  assert.equal(waitLabel(47 * 60 + 59, 'en'), 'in 47 h 59 min');
  assert.equal(waitLabel(3 * 1440 + 200, 'th'), 'อีก 3 วัน');
});

test('a line of the history leads to what it is about', () => {
  const line = (table_name, new_data = {}, action = 'UPDATE') => ({ table_name, record_id: 'r1', action, new_data });
  assert.equal(activityLink(line('events')), '/events/r1');
  assert.equal(activityLink(line('department_requests')), '/requests/r1');
  assert.equal(activityLink(line('event_tasks', { event_id: 'e1' })), '/events/e1?task=r1');
  assert.equal(activityLink(line('event_sessions', { event_id: 'e1' })), '/events/e1');
});

test('a ticked job is finished, and a thing moved to the bin is deleted', () => {
  const change = (old_data, new_data, action = 'UPDATE') => activityVerb({ action, old_data, new_data });
  assert.equal(change({ status: 'not_started' }, { status: 'completed' }), 'finished');
  assert.equal(change({ status: 'completed', title: 'a' }, { status: 'completed', title: 'b' }), 'UPDATE');
  assert.equal(change({ deleted_at: null }, { deleted_at: '2026-12-24T00:00:00Z' }), 'DELETE');
  assert.equal(change({ status: 'completed' }, { status: 'not_started' }), 'UPDATE');
  assert.equal(change(null, { status: 'completed' }, 'INSERT'), 'INSERT');
});

test('nothing that is gone, or has no page, pretends to be a link', () => {
  const line = (table_name, new_data, action = 'UPDATE') => ({ table_name, record_id: 'r1', action, new_data });
  assert.equal(activityLink(line('events', null, 'DELETE')), null);
  assert.equal(activityLink(line('events', { deleted_at: '2026-12-24T00:00:00Z' })), null);
  assert.equal(activityLink(line('event_tasks', {})), null);
  assert.equal(activityLink(line('profiles', { full_name: 'Eye' })), null);
});
