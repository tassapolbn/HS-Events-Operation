import { test } from 'node:test';
import assert from 'node:assert/strict';
import { formatDate, formatDateRange, formatDateTime, initialOf } from '../src/lib/utils.ts';

test('Thai board dates show the Buddhist year, including month labels and repeated years', () => {
  assert.equal(formatDate('2026-11-23', 'th', 'd MMMM yyyy'), '23 พฤศจิกายน 2569');
  assert.equal(formatDate('2026-11-23', 'th', 'MMMM yyyy'), 'พฤศจิกายน 2569');
  assert.equal(formatDate('2026-11-23', 'th', 'MMM yyyy / yyyy'), 'พ.ย. 2569 / 2569');
  assert.match(formatDate(new Date(2026, 10, 23), 'th'), /2569$/);
});

test('English board dates keep the Gregorian year', () => {
  assert.equal(formatDate('2026-11-23', 'en', 'd MMMM yyyy'), '23 November 2026');
});

test('board ranges across years show each endpoint year in both languages', () => {
  assert.equal(formatDateRange('2026-12-31', '2027-01-01', 'th', 'd MMMM yyyy'), '31 ธันวาคม 2569 – 1 มกราคม 2570');
  assert.equal(formatDateRange('2026-12-31', '2027-01-01', 'en', 'd MMMM yyyy'), '31 December 2026 – 1 January 2027');
});

test('board ranges within one year show the year once', () => {
  assert.equal(formatDateRange('2026-11-23', '2026-11-24', 'th', 'd MMMM yyyy'), '23 พฤศจิกายน – 24 พฤศจิกายน 2569');
  assert.equal(formatDateRange('2026-11-23', '2026-11-24', 'en', 'd MMMM yyyy'), '23 November – 24 November 2026');
});

test('missing dates and single-day ranges keep existing formatting behavior', () => {
  assert.equal(formatDate(null, 'th'), '-');
  assert.equal(formatDate(undefined, 'en'), '-');
  for (const end of [null, undefined, '2026-11-23', '2026-11-22']) {
    assert.equal(formatDateRange('2026-11-23', end, 'th'), formatDate('2026-11-23', 'th'));
  }
});

test('date helpers use Buddhist display years and Gregorian data dates', () => {
  assert.equal(formatDate('2026-11-23', 'th', 'yyyy-MM-dd'), '2026-11-23');
  assert.equal(formatDateRange('2026-12-31', '2027-01-01', 'th', 'd MMMM yyyy'), '31 ธันวาคม 2569 – 1 มกราคม 2570');
});

test('Thai date-times use the Buddhist year', () => {
  assert.equal(formatDateTime('2026-11-23T14:05:00', 'th'), '23 พ.ย. 2569 14:05');
  assert.equal(formatDateTime(null, 'th'), '-');
  assert.equal(formatDate('2026-11-23', 'th', 'yyyy / yyyy'), '2026 / 2026');
});

test('initials skip leading Thai vowels and handle empty names', () => {
  assert.equal(initialOf(' alice '), 'A');
  assert.equal(initialOf(''), '?');
  assert.equal(initialOf('  '), '?');
  assert.equal(initialOf('สมชาย'), 'ส');
  for (const vowel of ['เ', 'แ', 'โ', 'ใ', 'ไ']) assert.equal(initialOf(vowel + 'ก'), 'ก');
  assert.equal(initialOf('เ'), '?');
});
