import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { groupJobs } from '../src/lib/myJobs.ts';

const source = path => readFileSync(new URL(`../src/${path}`, import.meta.url), 'utf8');

const today = '2026-12-24';
const event = (id, event_date, end_date = null) => ({ id, name: id, event_date, end_date });
let count = 0;
const job = (events, status = 'not_started', extra = {}) => ({ id: `j${++count}`, event_id: events.id, events, status, sort_order: count, start_time: null, ...extra });

test('department jobs read the event campus without splitting the cache', () => {
  const hook = source('hooks/useTasks.ts').split('export function useMyDepartmentTasks')[1];
  const columns = hook.match(/events!inner\(([^)]+)\)/)[1].split(',').map(column => column.trim());
  assert.ok(columns.includes('campus'));
  assert.match(hook, /events: \{[^}]*campus: Campus/);
  assert.match(hook, /queryKey: \['my-tasks', departmentId\]/);
});

test('the department page filters both cached lists by the campus switch', () => {
  const page = source('pages/MyDepartmentPage.tsx');
  assert.match(page, /const \{ campus, campusFilter, setCampus \} = useCampus\(\)/);
  assert.match(page, /data: allTasks[^\n]*useMyDepartmentTasks/);
  assert.match(page, /data: allRequests[^\n]*useRequests/);
  assert.match(page, /const tasks = useMemo\(\s*\(\) => campusFilter === undefined \? allTasks : allTasks\?\.filter\(\(job\) => job\.events\.campus === campusFilter\),\s*\[allTasks, campusFilter\]/);
  assert.match(page, /const requests = useMemo\(\s*\(\) => campusFilter === undefined \? allRequests : allRequests\?\.filter\(\(request\) => request\.campus === campusFilter\),\s*\[allRequests, campusFilter\]/);
});

test('what is ahead comes first, soonest on top, and what is over at the end, latest first', () => {
  const jobs = ['2026-12-01', '2026-12-30', '2026-12-24', '2026-12-15'].map((day) => job(event(day, day)));
  assert.deepEqual(groupJobs(jobs, today).map((group) => [group.event.id, group.past]), [
    ['2026-12-24', false], ['2026-12-30', false], ['2026-12-15', true], ['2026-12-01', true]
  ]);
});

test('an event of several days is not over before its last day is', () => {
  assert.equal(groupJobs([job(event('a', '2026-12-22', '2026-12-24'))], today)[0].past, false);
  assert.equal(groupJobs([job(event('a', '2026-12-22', '2026-12-23'))], today)[0].past, true);
});

test('done and cancelled jobs are set apart, and a cancelled one no longer counts', () => {
  const a = event('a', today);
  const [group] = groupJobs([job(a, 'completed'), job(a), job(a, 'cancelled'), job(a, 'in_progress')], today);
  assert.deepEqual([group.open.length, group.closed.length, group.done, group.total], [2, 2, 1, 3]);
});

test('jobs with a time come in the order of the day, the others after them as they were arranged', () => {
  const a = event('a', today);
  const jobs = [
    job(a, 'not_started', { id: 'none' }),
    job(a, 'not_started', { id: 'noon', start_time: '2026-12-24T05:00:00.000Z' }),
    job(a, 'not_started', { id: 'early', start_time: '2026-12-24T01:00:00.000Z' }),
    job(a, 'not_started', { id: 'none-2' })
  ];
  assert.deepEqual(groupJobs(jobs, today)[0].open.map((j) => j.id), ['early', 'noon', 'none', 'none-2']);
});
