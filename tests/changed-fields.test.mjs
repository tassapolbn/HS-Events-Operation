import { test } from 'node:test';
import assert from 'node:assert/strict';
import { changedFields } from '../src/lib/changedFields.ts';

test('unchanged fields produce no update', () => {
  assert.deepEqual(changedFields({ title: 'Sports day', status: 'done' }, { title: 'Sports day', status: 'done' }), {});
});

test('only the edited field is sent, preserving a colleague\'s status change', () => {
  const changes = changedFields({ title: 'Sports day', status: 'not_started' }, { title: 'Sports afternoon', status: 'not_started' });
  assert.deepEqual(changes, { title: 'Sports afternoon' });
  assert.deepEqual({ title: 'Sports day', status: 'done', ...changes }, { title: 'Sports afternoon', status: 'done' });
});

test('null can be replaced with a value or clear a value', () => {
  assert.deepEqual(changedFields({ session_id: null }, { session_id: 'session-1' }), { session_id: 'session-1' });
  assert.deepEqual(changedFields({ session_id: 'session-1' }, { session_id: null }), { session_id: null });
});

test('a changed contact list is included', () => {
  const before = { contacts: [{ name: 'Office', phone: '123' }] };
  const after = { contacts: [{ name: 'Office', phone: '456' }] };
  assert.deepEqual(changedFields(before, after), after);
});

test('an equal contact list in a separate object is unchanged', () => {
  assert.deepEqual(changedFields(
    { contacts: [{ name: 'Office', phone: '123' }] },
    { contacts: [{ name: 'Office', phone: '123' }] }
  ), {});
});

test('only keys in the submitted values are compared', () => {
  assert.deepEqual(changedFields({ title: 'Sports day', status: 'done' }, { title: 'Sports day' }), {});
});
