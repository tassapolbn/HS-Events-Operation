import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { QueryClient, QueryObserver, onlineManager } from '@tanstack/react-query';
import { cannotLoad, isGone, retryFailed } from '../src/lib/loadState.ts';

const read = (path) => readFile(new URL(`../${path}`, import.meta.url), 'utf8').then((text) => text.replace(/\r\n/g, '\n'));
const settled = () => new Promise((resolve) => setTimeout(resolve, 20));

/** A question whose answer can be made to fail, watched as a page watches it */
function watch(answer) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  client.mount();
  const observer = new QueryObserver(client, { queryKey: ['work'], queryFn: answer });
  const seen = [];
  const stop = observer.subscribe((result) => seen.push(cannotLoad(result)));
  return { observer, seen, stop: () => { stop(); client.clear(); client.unmount(); } };
}

test('a record that was deleted is told apart from one that could not be read', () => {
  assert.equal(isGone({ code: 'PGRST116', message: 'No rows' }), true);
  assert.equal(isGone({ code: '', message: 'TypeError: Failed to fetch' }), false);
  assert.equal(isGone(new Error('Failed to fetch')), false);
  assert.equal(isGone(null), false);
});

test('only a failed read is tried again on a timer', () => {
  assert.equal(retryFailed({ state: { status: 'error' } }), 15_000);
  assert.equal(retryFailed({ state: { status: 'success' } }), false);
  assert.equal(retryFailed({ state: { status: 'pending' } }), false);
});

test('an empty answer is not a problem, and neither is the first moment of loading', async () => {
  const work = watch(async () => []);
  assert.equal(cannotLoad(work.observer.getCurrentResult()), false);
  await settled();
  assert.deepEqual(work.observer.getCurrentResult().data, []);
  assert.equal(work.seen.includes(true), false);
  work.stop();
});

test('after a failure the problem stays on the screen while it tries again, and goes with the first answer', async () => {
  let broken = true;
  const work = watch(async () => {
    if (broken) throw new Error('Failed to fetch');
    return ['a job'];
  });
  await settled();
  assert.equal(cannotLoad(work.observer.getCurrentResult()), true);
  work.seen.length = 0;
  void work.observer.refetch();
  await settled();
  assert.ok(work.seen.length > 1, 'the next try was seen');
  assert.ok(work.seen.every(Boolean), 'it never changed to a loading picture and back');
  broken = false;
  await work.observer.refetch();
  await settled();
  assert.equal(cannotLoad(work.observer.getCurrentResult()), false);
  // Later failures leave the work that is known in view
  broken = true;
  await work.observer.refetch();
  assert.equal(work.observer.getCurrentResult().isError, true);
  assert.equal(cannotLoad(work.observer.getCurrentResult()), false);
  work.stop();
});

test('without a connection a page that never loaded says so, and fills in by itself when it is back', { timeout: 5000 }, async () => {
  onlineManager.setOnline(false);
  const work = watch(async () => ['a job']);
  assert.equal(cannotLoad(work.observer.getCurrentResult()), true);
  onlineManager.setOnline(true);
  await settled();
  assert.deepEqual(work.observer.getCurrentResult().data, ['a job']);
  assert.equal(cannotLoad(work.observer.getCurrentResult()), false);
  work.stop();
});

test('no list calls itself empty when it was never read', async () => {
  for (const [file, name] of [['EventsPage', 'events'], ['RequestsPage', 'requests'], ['TemplatesPage', 'templates']]) {
    const page = await read(`src/pages/${file}.tsx`);
    assert.match(page, new RegExp(`\\) : !${name} \\? \\(\\s*<LoadProblem`), file);
    assert.doesNotMatch(page, new RegExp(`!${name} \\|\\| ${name}\\.length === 0`), file);
  }
  const department = await read('src/pages/MyDepartmentPage.tsx');
  assert.match(department, /\) : !tasks \? \(\s*<LoadProblem/);
  assert.match(department, /\) : !requests \? \(\s*<LoadProblem/);
});

test('every question the wall board asks is asked again after a failure', async () => {
  const board = await read('src/hooks/usePublicDisplay.ts');
  assert.match(board, /LIVE_QUERY = \{[^}]*refetchInterval: retryFailed/);
  assert.match(board, /queryKey: \['display', 'departments'\],[^}]*refetchInterval: retryFailed/);
  assert.match(await read('src/hooks/useAnnouncements.ts'), /queryKey: \['display', 'announcements'[^}]*refetchInterval: retryFailed/);
});
