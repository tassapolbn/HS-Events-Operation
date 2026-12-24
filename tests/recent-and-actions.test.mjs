import { test } from 'node:test';
import assert from 'node:assert/strict';
import { addRecent, forgetEvent, parseRecent, readRecentEvents, rememberEvent, removeRecent } from '../src/lib/recentEvents.ts';
import { matchActions } from '../src/lib/quickActions.ts';
import { timeAgo } from '../src/lib/utils.ts';

const event = (id, name = id) => ({ id, name, date: '2026-12-24', color: '#7a2648', campus: 'HSC' });

test('recent events: newest first, each once, with its present name, and no more than fit', () => {
  let list = [];
  for (const id of ['a', 'b', 'c']) list = addRecent(list, event(id));
  assert.deepEqual(list.map((item) => item.id), ['c', 'b', 'a']);
  list = addRecent(list, event('a', 'Renamed'));
  assert.deepEqual(list.map((item) => item.id), ['a', 'c', 'b']);
  assert.equal(list[0].name, 'Renamed');
  for (const id of ['d', 'e', 'f']) list = addRecent(list, event(id));
  assert.deepEqual(list.map((item) => item.id), ['f', 'e', 'd', 'a', 'c']);
  assert.deepEqual(removeRecent(list, 'd').map((item) => item.id), ['f', 'e', 'a', 'c']);
});

test('recent events: anything odd in storage is ignored', () => {
  for (const raw of [null, undefined, '', 'oops', '{}', '"text"', '[1, null, {"id": "x"}]']) assert.deepEqual(parseRecent(raw), []);
  assert.deepEqual(parseRecent(JSON.stringify([event('a'), { id: 5 }, event('b')])).map((item) => item.id), ['a', 'b']);
});

test('recent events: blocked storage never throws, working storage remembers and forgets', () => {
  const before = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  try {
    Object.defineProperty(globalThis, 'localStorage', { configurable: true, get() { throw new Error('blocked'); } });
    assert.deepEqual(readRecentEvents(), []);
    rememberEvent(event('a'));
    forgetEvent('a');

    const saved = new Map();
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      value: { getItem: (key) => saved.get(key) ?? null, setItem: (key, value) => saved.set(key, value) }
    });
    rememberEvent(event('a'));
    rememberEvent(event('b'));
    forgetEvent('a');
    assert.deepEqual(readRecentEvents().map((item) => item.id), ['b']);
  } finally {
    if (before) Object.defineProperty(globalThis, 'localStorage', before);
    else delete globalThis.localStorage;
  }
});

test('actions match on every typed word, in either language, whatever the case', () => {
  const actions = [
    { id: 'new-event', group: 'create', label: 'สร้างกิจกรรม', keywords: 'create new add event สร้าง เพิ่ม' },
    { id: 'board', group: 'go', label: 'บอร์ด HSC', keywords: 'display board tv screen จอ' },
    { id: 'theme', group: 'setting', label: 'โหมดมืด', keywords: 'dark light theme มืด สว่าง' }
  ];
  const ids = (query) => matchActions(actions, query).map((action) => action.id);
  assert.deepEqual(ids(''), ['new-event', 'board', 'theme']);
  assert.deepEqual(ids('   '), ['new-event', 'board', 'theme']);
  assert.deepEqual(ids('NEW event'), ['new-event']);
  assert.deepEqual(ids('สร้าง'), ['new-event']);
  assert.deepEqual(ids('hsc board'), ['board']);
  assert.deepEqual(ids('dark mode'), []);
  assert.deepEqual(ids('nothing'), []);
});

test('times under a day read as a distance, older ones as a date', () => {
  const now = Date.parse('2026-12-24T15:20:00+07:00');
  const ago = (minutes) => new Date(now - minutes * 60_000).toISOString();
  assert.equal(timeAgo(ago(0), 'en', now), 'just now');
  assert.equal(timeAgo(ago(0.9), 'th', now), 'เมื่อสักครู่');
  // A device clock that runs behind the server
  assert.equal(timeAgo(ago(-3), 'en', now), 'just now');
  assert.equal(timeAgo(ago(1), 'en', now), '1 minute ago');
  assert.equal(timeAgo(ago(18), 'en', now), '18 minutes ago');
  assert.equal(timeAgo(ago(18), 'th', now), '18 นาทีที่แล้ว');
  assert.equal(timeAgo(ago(60), 'en', now), '1 hour ago');
  assert.equal(timeAgo(ago(60 * 23 + 59), 'th', now), '23 ชั่วโมงที่แล้ว');
  assert.match(timeAgo(ago(60 * 24), 'th', now), /ธ\.ค\. 2569/);
  assert.equal(timeAgo(null, 'en', now), '-');
});
