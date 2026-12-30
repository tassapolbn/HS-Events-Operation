import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { activeRequestCounts, activeRequestTotal } from '../src/lib/requestAlerts.ts';

const source = path => readFileSync(new URL(`../src/${path}`, import.meta.url), 'utf8');

test('active requests exclude completed and cancelled and count each department', () => {
  const requests = [
    { department_id: 'maintenance', status: 'new' },
    { department_id: 'maintenance', status: 'in_progress' },
    { department_id: 'it', status: 'acknowledged' },
    { department_id: 'it', status: 'completed' },
    { department_id: 'maintenance', status: 'cancelled' },
    { department_id: 'kitchen', status: 'completed' }
  ];
  assert.deepEqual(activeRequestCounts(requests), { maintenance: 2, it: 1 });
});

test('the counts can be asked for one campus only', () => {
  const requests = [
    { department_id: 'maintenance', status: 'new', campus: 'HSC' },
    { department_id: 'maintenance', status: 'in_progress', campus: 'HSN' },
    { department_id: 'maintenance', status: 'completed', campus: 'HSN' },
    { department_id: 'it', status: 'acknowledged', campus: 'HSC' }
  ];
  assert.deepEqual(activeRequestCounts(requests, 'HSC'), { maintenance: 1, it: 1 });
  assert.deepEqual(activeRequestCounts(requests, 'HSN'), { maintenance: 1 });
  assert.deepEqual(activeRequestCounts(requests, undefined), { maintenance: 2, it: 1 });
});

test('totals support one department, all departments and empty input', () => {
  const counts = { maintenance: 2, it: 1 };
  assert.equal(activeRequestTotal(counts, 'maintenance'), 2);
  assert.equal(activeRequestTotal(counts, 'missing'), 0);
  assert.equal(activeRequestTotal(counts), 3);
  assert.equal(activeRequestTotal(counts, ''), 3);
  assert.deepEqual(activeRequestCounts([]), {});
  assert.equal(activeRequestTotal({}), 0);
  assert.equal(activeRequestTotal({}, 'it'), 0);
});

test('board alert counts come from the raw feed and are passed to the shell', () => {
  const board = source('pages/DisplayBoardPage.tsx');
  assert.match(board, /const requestCounts = useMemo\(\(\) => activeRequestCounts\(rawRequestsQuery\.data \?\? \[\]\), \[rawRequestsQuery\.data\]\)/);
  assert.match(board, /requestCounts=\{requestCounts\}/);
  assert.match(board, /onSelectDepartment=\{selectDepartment\}/);
  assert.match(board, /onClick=\{\(\) => selectDepartment\(dept\.id\)\}/);
  assert.match(board, /scrollIntoView\([\s\S]*?prefers-reduced-motion/);
});

test('display shell has an accessible requests tab badge and distinct department badges', () => {
  const shell = source('components/display/DisplayShell.tsx');
  assert.match(shell, /activeRequestTotal\(requestCounts, selectedDepartmentId\)/);
  // The tab: only a count that is not zero, marked as waiting for an answer, and said in words
  const tab = shell.split("value: 'requests',")[1].split(']}')[0];
  assert.match(tab, /count: requestCount > 0 \? requestCount : undefined/);
  assert.match(tab, /alert: true/);
  assert.match(tab, /ariaLabel: requestCount > 0 \? `[^`]*requestLabel\(requestCount\)/);
  // How such a count is drawn: amber. The button's own label is read out instead of what is inside it.
  const badge = source('components/ui/Segmented.tsx').split('option.count !== undefined')[1].split('{option.count}')[0];
  assert.match(badge, /option\.alert\s*\? 'bg-amber-100 /);
  assert.match(source('components/ui/Segmented.tsx'), /aria-label=\{option\.ariaLabel/);
  assert.match(shell, /requestBadge\(requestCounts\[dept\.id\] \?\? 0, active\)/);
});

test('counts query uses request invalidation, campus and archive-safe filtering', () => {
  const hook = source('hooks/useRequests.ts').split('export function useActiveRequestCounts')[1].split('export function useRequest(')[0];
  // Read again after a switch, but both campuses are in every reading: the numbers must not blink
  assert.match(hook, /queryKey: \['requests', 'active-counts', campus \?\? 'all'\]/);
  assert.match(hook, /placeholderData: \(previous\) => previous,/);
  assert.match(hook, /\.select\('department_id, status, campus'\)/);
  assert.doesNotMatch(hook, /\.eq\('campus'/);
  assert.match(hook, /\.is\('deleted_at', null\)/);
  assert.match(hook, /\.is\('archived_at', null\)/);
  assert.match(hook, /\.not\('status', 'in', '\(completed,cancelled\)'\)/);
  assert.match(hook, /isArchiveSchemaMissing\(error\).*build\(false\)/);
  assert.match(hook, /select: \(open\) => activeRequestCounts\(open, campus\)/);
});

test('signed-in alerts follow the campus switch in navigation and the reminder', () => {
  const sidebar = source('components/layout/Sidebar.tsx');
  assert.match(sidebar, /useActiveRequestCounts\(campusFilter\)/);
  assert.match(sidebar, /profile\?\.department_id && !isEventsTeam \? departmentCount : activeRequestTotal/);
  assert.match(source('components/layout/AppLayout.tsx'), /<TodayAlerts \/>\s*<RequestAlerts \/>/);
  const reminder = source('components/layout/RequestAlerts.tsx');
  assert.match(reminder, /const \{ campus, campusFilter \} = useCampus\(\)/);
  assert.match(reminder, /useActiveRequestCounts\(campusFilter\)/);
  assert.ok(reminder.includes('const signature = `${departmentId}:${campus}:${count}`'));
  assert.match(reminder, /!departmentId \|\| isEventsTeam \|\| count === 0 \|\| hidden === signature/);
  assert.match(reminder, /searchParams\.get\('tab'\) === 'requests'/);
  assert.match(reminder, /to="\/my-department\?tab=requests"/);
  assert.match(reminder, /localStorage\.removeItem\(HIDDEN_KEY\)/);
  assert.match(source('pages/MyDepartmentPage.tsx'), /searchParams\.get\('tab'\) === 'requests'/);
});
