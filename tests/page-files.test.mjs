import test from 'node:test';
import assert from 'node:assert/strict';
import { fileOf, recoverFile, repairFor, TRY_AGAIN_MS } from '../src/lib/pageFiles.ts';

const FILE = 'https://board.test/assets/CalendarPage-abc123.js';
const lost = () => new TypeError(`Failed to fetch dynamically imported module: ${FILE}`);
const never = Symbol('still waiting');
/** The value, or `never` when the promise has not settled by now */
const settled = (promise) => Promise.race([promise, new Promise((resolve) => setTimeout(resolve, 20, never))]);

/** A browser and a site: `live` is what version.json says each time it is asked, null when nobody answers */
function surroundings({ live = ['new'], lastAttempt = null, remembers = true } = {}) {
  const log = [];
  const answers = [...live];
  return {
    log,
    fetcher: async (url, options) => {
      if (!String(url).startsWith('/version.json')) {
        log.push(['refresh', url, options?.cache]);
        return new Response('<!doctype html>');
      }
      const build = answers.length > 1 ? answers.shift() : answers[0];
      if (build === null) throw new TypeError('Failed to fetch');
      return Response.json({ build });
    },
    lastAttempt: () => lastAttempt,
    remember: (attempt) => {
      log.push(['remember', attempt.build]);
      return remembers;
    },
    reload: () => log.push(['reload']),
    pause: async () => log.push(['pause']),
    now: () => 1_000_000
  };
}

test('waits while nobody answers, reloads once, and gives up when that has just not helped', () => {
  const now = 1_000_000;
  assert.equal(repairFor({ live: null, lastAttempt: null, now }), 'wait');
  assert.equal(repairFor({ live: 'b', lastAttempt: null, now }), 'reload');
  assert.equal(repairFor({ live: 'b', lastAttempt: { build: 'b', at: now - 5_000 }, now }), 'give-up');
  assert.equal(repairFor({ live: 'b', lastAttempt: { build: 'b', at: now - TRY_AGAIN_MS }, now }), 'reload');
  assert.equal(repairFor({ live: 'c', lastAttempt: { build: 'b', at: now - 5_000 }, now }), 'reload');
});

test('finds the lost file in the message of the browser', () => {
  assert.equal(fileOf(lost()), FILE);
  assert.equal(fileOf(new TypeError('Importing a module script failed.')), null);
  assert.equal(fileOf(new Error('https://elsewhere.test/page')), null);
  assert.equal(fileOf(undefined), null);
});

test('asks for the file afresh first, and carries on when that was enough', async () => {
  const around = surroundings();
  assert.equal(await recoverFile(lost(), async () => 'page', around), 'page');
  assert.deepEqual(around.log, [['refresh', FILE, 'reload']]);
});

test('a file that went with an old release reloads the page once, and what is shown stays until then', async () => {
  const around = surroundings();
  const result = recoverFile(lost(), async () => { throw lost(); }, around);
  assert.equal(await settled(result), never);
  assert.deepEqual(around.log, [['refresh', FILE, 'reload'], ['remember', 'new'], ['reload']]);
});

test('without a connection it waits, then goes on by itself', async () => {
  const around = surroundings({ live: [null, null, 'same'] });
  const result = recoverFile(lost(), async () => { throw lost(); }, around);
  assert.equal(await settled(result), never);
  assert.deepEqual(around.log.map(([what]) => what), ['refresh', 'pause', 'pause', 'remember', 'reload']);
});

test('never reloads over and over: not twice in a row, and not when the browser forgets', async () => {
  const again = surroundings({ lastAttempt: { build: 'new', at: 999_000 } });
  await assert.rejects(recoverFile(lost(), async () => { throw lost(); }, again), /CalendarPage/);
  assert.ok(!again.log.some(([what]) => what === 'reload'));
  const forgets = surroundings({ remembers: false });
  await assert.rejects(recoverFile(lost(), async () => { throw lost(); }, forgets), /CalendarPage/);
  assert.ok(!forgets.log.some(([what]) => what === 'reload'));
});
