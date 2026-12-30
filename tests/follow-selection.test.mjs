import assert from 'node:assert/strict';
import test from 'node:test';
import { findJob, followBlock, followCell, followRows, jobsBetween, nextCell, nextRow } from '../src/lib/followSelection.ts';

const columns = ['hk', 'kt', 'mt'];
/** sheet({ morning: { hk: 'a b', kt: 'c' } }) */
const sheet = (bands) => new Map(Object.entries(bands).map(([key, jobs]) => {
  const lists = new Map(columns.map((dept) => [dept, (jobs[dept] ?? '').split(' ').filter(Boolean).map((id) => ({ id }))]));
  return [key, { columns: lists, rows: Math.max(...[...lists.values()].map((list) => list.length)) }];
}));
const cell = (group, dept, row) => ({ group, dept, row });

const before = sheet({ '': { hk: 'x' }, morning: { hk: 'a b c', kt: 'd' }, evening: { hk: 'e' } });

test('a cell stays with its job when rows are added, removed or moved around it', () => {
  const at = cell('morning', 'hk', 1);
  assert.deepEqual(followCell(before, before, at), at);
  assert.deepEqual(followCell(before, sheet({ morning: { hk: 'new a b c', kt: 'd' } }), at), cell('morning', 'hk', 2));
  assert.deepEqual(followCell(before, sheet({ morning: { hk: 'b c', kt: 'd' } }), at), cell('morning', 'hk', 0));
  assert.deepEqual(followCell(before, sheet({ morning: { hk: 'a c', kt: 'd b' } }), at), cell('morning', 'kt', 1));
  assert.deepEqual(followCell(before, sheet({ morning: { hk: 'a c' }, evening: { hk: 'b e' } }), at), cell('evening', 'hk', 0));
  // The session was deleted, so its jobs belong to the whole event
  assert.deepEqual(followCell(before, sheet({ '': { hk: 'x a b c' } }), at), cell('', 'hk', 2));
});

test('a cell whose job is gone leads nowhere, never to the next job', () => {
  assert.equal(followCell(before, sheet({ morning: { hk: 'a c', kt: 'd' } }), cell('morning', 'hk', 1)), null);
});

test('an empty cell stays empty', () => {
  const foot = cell('morning', 'kt', 1);
  assert.deepEqual(followCell(before, sheet({ morning: { hk: 'a b c', kt: 'd new' } }), foot), cell('morning', 'kt', 2));
  // One further down does not need to move
  assert.deepEqual(followCell(before, sheet({ morning: { hk: 'a b c', kt: 'd new' } }), cell('morning', 'kt', 3)), cell('morning', 'kt', 3));
  // A row that is no longer drawn is no place to be
  assert.deepEqual(followCell(before, sheet({ morning: { hk: 'a', kt: 'd' } }), cell('morning', 'kt', 3)), cell('morning', 'kt', 1));
  assert.equal(followCell(before, sheet({ evening: { hk: 'e' } }), foot), null);
  // Two jobs typed quickly: the cursor waits one row further than the sheet shows
  assert.deepEqual(followCell(before, sheet({ morning: { hk: 'a b c', kt: 'd one two' } }), cell('morning', 'kt', 2)), cell('morning', 'kt', 3));
});

test('after deleting, the cell goes to the next job even when a colleague changed the column too', () => {
  const at = cell('morning', 'hk', 1);
  assert.deepEqual(nextCell(before, sheet({ morning: { hk: 'a c', kt: 'd' } }), at), cell('morning', 'hk', 1));
  // The reload also brings a job that a colleague put above, or takes the next one away
  assert.deepEqual(nextCell(before, sheet({ morning: { hk: 'new a c', kt: 'd' } }), at), cell('morning', 'hk', 2));
  assert.deepEqual(nextCell(before, sheet({ morning: { hk: 'new a', kt: 'd' } }), at), cell('morning', 'hk', 2));
  assert.deepEqual(nextCell(before, sheet({ morning: { hk: 'a' }, evening: { hk: 'c e' } }), at), cell('morning', 'hk', 1));
  // The last job of a column leaves its empty cell
  assert.deepEqual(nextCell(before, sheet({ morning: { hk: 'a b', kt: 'd' } }), cell('morning', 'hk', 2)), cell('morning', 'hk', 2));
  assert.deepEqual(nextCell(before, sheet({ morning: { hk: 'a b c' } }), cell('morning', 'kt', 0)), cell('morning', 'kt', 0));
  assert.equal(nextCell(before, sheet({ evening: { hk: 'e' } }), at), null);
});

test('a job is found wherever it is', () => {
  assert.deepEqual(findJob(before, 'e'), cell('evening', 'hk', 0));
  assert.equal(findJob(before, 'nobody'), null);
});

test('a block lists its jobs row by row from any corner', () => {
  const cells = [{ dept: 'hk', id: 'a' }, { dept: 'kt', id: 'd' }, { dept: 'hk', id: 'b' }, { dept: 'kt', id: null }];
  assert.deepEqual(jobsBetween(before, columns, cell('morning', 'hk', 0), cell('morning', 'kt', 1)), cells);
  assert.deepEqual(jobsBetween(before, columns, cell('morning', 'kt', 1), cell('morning', 'hk', 0)), cells);
  assert.deepEqual(jobsBetween(before, columns, cell('morning', 'hidden', 0), cell('morning', 'kt', 1)), []);
});

test('a block moves as a whole or shrinks to the cell in use', () => {
  const [from, to] = [cell('morning', 'hk', 1), cell('morning', 'hk', 2)];
  assert.deepEqual(followBlock(before, sheet({ morning: { hk: 'new a b c', kt: 'd' } }), columns, from, to),
    { cursor: cell('morning', 'hk', 2), focus: cell('morning', 'hk', 3) });
  // A job slipped in between, one was taken out, or one went to another session
  for (const hk of ['a b new c', 'a b', 'a c b']) {
    const at = followCell(before, sheet({ morning: { hk } }), from);
    assert.deepEqual(followBlock(before, sheet({ morning: { hk } }), columns, from, to), { cursor: at, focus: null });
  }
  assert.deepEqual(followBlock(before, sheet({ morning: { hk: 'a b' }, evening: { hk: 'c e' } }), columns, from, to),
    { cursor: cell('morning', 'hk', 1), focus: null });
  // Two columns, and only one of them moved
  assert.deepEqual(followBlock(before, sheet({ morning: { hk: 'new a b c', kt: 'd' } }), columns, cell('morning', 'hk', 0), cell('morning', 'kt', 0)),
    { cursor: cell('morning', 'hk', 1), focus: null });
  assert.deepEqual(followBlock(before, sheet({ morning: { hk: 'a c' } }), columns, from, to), { cursor: null, focus: null });
  assert.deepEqual(followBlock(before, before, columns, from, null), { cursor: from, focus: null });
});

test('the list layout follows its rows the same way', () => {
  const ids = ['a', 'b', 'c', 'd'];
  const one = { r: 1, c: 2, r2: 1, c2: 2 };
  const block = { r: 2, c: 0, r2: 1, c2: 3 };
  assert.deepEqual(followRows(ids, ids, block), block);
  assert.deepEqual(followRows(ids, ['new', ...ids], one), { r: 2, c: 2, r2: 2, c2: 2 });
  assert.deepEqual(followRows(ids, ['new', ...ids], block), { r: 3, c: 0, r2: 2, c2: 3 });
  assert.deepEqual(followRows(ids, ['b', 'c', 'd'], block), { r: 1, c: 0, r2: 0, c2: 3 });
  assert.deepEqual(followRows(ids, ['a', 'b', 'new', 'c', 'd'], block), { r: 3, c: 0, r2: 3, c2: 3 });
  assert.equal(followRows(ids, ['a', 'c', 'd'], one), null);
  // Rows this person deleted leave the place to the next row
  assert.deepEqual(nextRow(ids, ['a', 'c', 'd'], one), { r: 1, c: 2, r2: 1, c2: 2 });
  assert.deepEqual(nextRow(ids, ['new', 'a', 'd'], block), { r: 2, c: 0, r2: 2, c2: 3 });
  assert.deepEqual(nextRow(ids, ['a', 'b', 'c'], { r: 3, c: 1, r2: 3, c2: 1 }), { r: 2, c: 1, r2: 2, c2: 1 });
  assert.equal(nextRow(['a'], [], { r: 0, c: 0, r2: 0, c2: 0 }), null);
});
