import { test } from 'node:test';
import assert from 'node:assert/strict';
import { todayTomorrowAlerts } from '../src/lib/calendarDays.ts';
import { todaySchedule } from '../src/lib/todaySchedule.ts';

const today = '2026-12-24';
const at = (time, day = today) => new Date(`${day}T${time}:00+07:00`).toISOString();
const ms = (time, day = today) => Date.parse(at(time, day));

const event = (id, extra = {}) => ({ id, name: `Event ${id}`, event_date: today, end_date: null, status: 'scheduled', location: 'Atrium', header_color: '#7a2648', ...extra });
const session = (id, event_id, from, to, extra = {}) => ({
  id, event_id, title: `Session ${id}`, session_date: today, location: '', start_time: from ? at(from) : null, end_time: to ? at(to) : null, ...extra
});
const job = (event_id, session_id, department_id = 'hk', status = 'not_started') => ({ event_id, session_id, department_id, status });

const schedule = (events, sessions, now, tasks = []) =>
  todaySchedule({ entries: todayTomorrowAlerts(events, sessions, today).find((alert) => alert.day === today)?.entries ?? [], tasks, now: ms(now) });

test('what is on now, what is next, and what is over', () => {
  const result = schedule([event('a')], [session('1', 'a', '08:00', '12:00'), session('2', 'a', '14:00', '16:00'), session('3', 'a', '17:30', '19:30')], '15:20');
  assert.deepEqual(result.items.map((item) => item.state), ['past', 'live', 'later']);
  assert.deepEqual(result.live.map((item) => item.key), ['2']);
  assert.equal(result.next.key, '3');
  assert.equal(result.next.startLabel, '17:30');
  assert.equal(result.next.location, 'Atrium');
});

test('the ribbon leaves an hour on either side, and places the sessions and the time on it', () => {
  const result = schedule([event('a')], [session('1', 'a', '08:00', '12:00'), session('2', 'a', '17:30', '19:30')], '15:20');
  assert.equal(result.from, 7);
  assert.equal(result.to, 21);
  assert.equal(result.lanes, 1);
  assert.equal(result.items[0].left, 1 / 14);
  assert.equal(result.items[0].width, 4 / 14);
  assert.ok(Math.abs(result.nowAt - (15 + 1 / 3 - 7) / 14) < 1e-9);
});

test('a short day still gets ten hours, inside the day', () => {
  const morning = schedule([event('a')], [session('1', 'a', '01:00', '02:00')], '12:00');
  assert.deepEqual([morning.from, morning.to], [0, 10]);
  const evening = schedule([event('a')], [session('1', 'a', '22:30', '23:30')], '12:00');
  assert.deepEqual([evening.from, evening.to], [14, 24]);
});

test('the time is shown just outside the programme, but not hours away from it', () => {
  const sessions = [session('1', 'a', '08:00', '19:00')];
  assert.equal(schedule([event('a')], sessions, '05:30').from, 5);
  assert.equal(schedule([event('a')], sessions, '05:30').nowAt, 0.5 / 15);
  assert.equal(schedule([event('a')], sessions, '02:00').nowAt, null);
  assert.equal(schedule([event('a')], sessions, '21:30').to, 22);
});

test('sessions at the same time get rows of their own, and a row is used again when it is free', () => {
  const result = schedule([event('a'), event('b')], [
    session('1', 'a', '08:00', '10:00'), session('2', 'b', '09:00', '11:00'), session('3', 'a', '10:00', '12:00'), session('4', 'b', '09:30', '09:45')
  ], '07:30');
  assert.deepEqual(Object.fromEntries(result.items.map((item) => [item.key, item.lane])), { 1: 0, 2: 1, 4: 2, 3: 0 });
  assert.equal(result.lanes, 3);
});

test('a session without an end counts as two hours, but no end is claimed', () => {
  const [item] = schedule([event('a')], [session('1', 'a', '14:00', null)], '15:59').items;
  assert.equal(item.state, 'live');
  assert.equal(item.endLabel, '');
  assert.equal(schedule([event('a')], [session('1', 'a', '14:00', null)], '16:00').items[0].state, 'past');
});

test('a session that runs past midnight stops at the edge of the ribbon', () => {
  const [item] = schedule([event('a')], [session('1', 'a', '21:00', null, { end_time: at('01:00', '2026-12-25') })], '22:00').items;
  assert.equal(item.left + item.width, 1);
  assert.equal(item.endLabel, '01:00');
  assert.equal(item.state, 'live');
});

test('sessions without a time are kept, last, and off the ribbon', () => {
  const result = schedule([event('a')], [session('1', 'a', null, null), session('2', 'a', '09:00', '10:00')], '08:00');
  assert.deepEqual(result.items.map((item) => item.key), ['2', '1']);
  assert.equal(result.items[1].state, 'untimed');
  const none = schedule([event('a')], [session('1', 'a', null, null)], '08:00');
  assert.equal(none.lanes, 0);
  assert.equal(none.nowAt, null);
  assert.equal(none.next, null);
});

test('an event without sessions stands for itself, with its own times on this day only', () => {
  const [one] = schedule([event('a', { event_start: at('09:00'), event_finish: at('11:00') })], [], '08:00').items;
  assert.deepEqual([one.startLabel, one.endLabel, one.title], ['09:00', '11:00', '']);
  const [second] = schedule([event('a', { event_date: '2026-12-23', end_date: today, event_start: at('09:00', '2026-12-23'), event_finish: at('16:00') })], [], '08:00').items;
  assert.equal(second.state, 'untimed');
});

test('setup on the day before is work of today', () => {
  const [item] = schedule([event('a', { event_date: '2026-12-25' })], [session('1', 'a', '13:00', '16:00')], '12:00').items;
  assert.equal(item.prep, 'before');
});

test('jobs of today: its sessions, and the work without a session on the first day', () => {
  const result = schedule([event('a'), event('b', { event_date: '2026-12-23', end_date: today })], [session('1', 'a', '09:00', '10:00')], '08:00', [
    job('a', '1', 'hk', 'completed'), job('a', '1', 'sc'), job('a', '1', 'sc', 'in_progress'), job('a', null, 'kt'), job('a', '1', 'mt', 'cancelled'),
    job('a', 'tomorrow', 'hk'), job('b', null, 'hk')
  ]);
  assert.deepEqual(result.jobs, { done: 1, total: 4, open: { sc: 2, kt: 1 } });
  assert.deepEqual([result.items.find((item) => item.key === '1').done, result.items.find((item) => item.key === '1').total], [1, 3]);
});

test('seven sessions at once all fit', () => {
  const sessions = Array.from({ length: 7 }, (_, i) => session(String(i), 'a', '09:00', '11:00'));
  const result = schedule([event('a')], sessions, '10:00');
  assert.equal(result.lanes, 7);
  assert.equal(result.live.length, 7);
});

test('nothing today is an empty picture, not an error', () => {
  const result = todaySchedule({ entries: [], tasks: [job('a', null)], now: ms('10:00') });
  assert.deepEqual([result.items.length, result.lanes, result.next, result.jobs.total], [0, 0, null, 0]);
});
