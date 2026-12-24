import test from 'node:test';
import assert from 'node:assert/strict';
import { dueState, groupRequests } from '../src/lib/requestDue.ts';

const at = (day, time) => Date.parse(`${day}T${time}:00+07:00`);
const now = at('2026-12-24', '15:20');
const request = (extra = {}) => ({ id: 'r', status: 'new', due_date: null, due_at: null, ...extra });
const dueAt = (day, time) => request({ due_date: day, due_at: new Date(at(day, time)).toISOString() });

test('a deadline without a time lasts until the end of its day', () => {
  assert.deepEqual(dueState(request({ due_date: '2026-12-24' }), now), { kind: 'today', time: null });
  assert.deepEqual(dueState(request({ due_date: '2026-12-24' }), at('2026-12-24', '23:59')), { kind: 'today', time: null });
  assert.deepEqual(dueState(request({ due_date: '2026-12-24' }), at('2026-12-25', '00:01')), { kind: 'overdue', days: 1 });
});

test('the hour counts when there is one', () => {
  assert.deepEqual(dueState(dueAt('2026-12-24', '16:00'), now), { kind: 'today', time: '16:00' });
  assert.deepEqual(dueState(dueAt('2026-12-24', '15:00'), now), { kind: 'overdue', days: 0 });
});

test('days are the school\'s, whatever the device or the stored time zone says', () => {
  // 00:30 on the 25th in Phuket is still the 24th in London
  assert.deepEqual(dueState(dueAt('2026-12-25', '00:30'), now), { kind: 'in', days: 1 });
  assert.deepEqual(dueState(request({ due_date: '2026-12-29' }), at('2026-12-24', '00:10')), { kind: 'in', days: 5 });
  assert.deepEqual(dueState(request({ due_date: '2026-12-22' }), now), { kind: 'overdue', days: 2 });
});

test('no deadline, or work that is over, is never urgent', () => {
  assert.equal(dueState(request(), now), null);
  assert.equal(dueState(request({ due_date: '2026-12-01', status: 'completed' }), now), null);
  assert.equal(dueState(request({ due_date: '2026-12-01', status: 'cancelled' }), now), null);
});

test('late work comes first, then the nearest deadline, then no deadline, then what is over', () => {
  const list = [
    request({ id: 'none-1' }),
    request({ id: 'done', status: 'completed', due_date: '2026-12-01' }),
    request({ id: 'far', due_date: '2026-12-30' }),
    request({ id: 'late', due_date: '2026-12-22' }),
    request({ id: 'later', due_date: '2026-12-20' }),
    request({ id: 'near', due_date: '2026-12-24' }),
    request({ id: 'none-2' })
  ];
  assert.deepEqual(groupRequests(list, now).map((group) => [group.key, group.requests.map((r) => r.id)]), [
    ['late', ['later', 'late']],
    ['open', ['near', 'far', 'none-1', 'none-2']],
    ['closed', ['done']]
  ]);
  assert.deepEqual(groupRequests([], now), []);
});
