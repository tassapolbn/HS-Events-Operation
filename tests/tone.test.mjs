import { test } from 'node:test';
import assert from 'node:assert/strict';
import { contrast, toneOf, toneVars } from '../src/lib/tone.ts';

test('WCAG contrast has known endpoints and is symmetric', () => {
  assert.equal(contrast('#000', '#fff'), 21);
  assert.equal(contrast('#123456', '#123456'), 1);
  assert.equal(contrast('#abc', '#123'), contrast('#123', '#abc'));
});

for (const color of ['#0d9488', '#dc2626', '#d97706', '#16a34a', '#000000', '#ffffff', '#ffeb3b', '#fbcfe8', '#1a3c5e']) {
  test(`accessible tones for ${color}`, () => {
    const tone = toneOf(color);
    assert.equal(tone.solid, color);
    assert.ok(contrast(tone.ink, tone.soft) >= 4.5);
    assert.ok(contrast(tone.ink, '#ffffff') >= 4.5);
    assert.ok(contrast(tone.bar, '#e2e8f0') >= 3);
    assert.ok(contrast(tone.inkDark, tone.softDark) >= 4.5);
    assert.ok(contrast(tone.barDark, '#1e293b') >= 3);
    assert.ok(contrast(tone.stage, '#1a3c5e') >= 1.35);
    assert.ok(contrast(tone.stageBar, '#1a3c5e') >= 3);
    const white = contrast('#ffffff', color);
    assert.equal(tone.onSolid, white >= 4.5 || white > contrast('#0e1f31', color) ? '#ffffff' : '#0e1f31');
    assert.equal(tone.icon, white >= 3 ? '#ffffff' : '#0e1f31');
    assert.ok(contrast(tone.icon, color) >= 3);
    assert.strictEqual(toneOf(color), tone);
  });
}

test('the four department colours use white icons', () => {
  for (const color of ['#0d9488', '#dc2626', '#d97706', '#16a34a']) {
    assert.equal(toneOf(color).icon, '#ffffff');
  }
});

test('short and uppercase hex normalize to the same memoised tone', () => {
  assert.strictEqual(toneOf('#AbC'), toneOf('#aabbcc'));
  assert.equal(toneOf('#fff').soft, '#ffffff');
  assert.equal(toneOf('#000').soft, '#e0e0e0');
});

test('invalid input falls back and variables expose all nine shared colours', () => {
  for (const input of [null, undefined, '', 'red', '#ff', '#ffff', '#12345678', '#gggggg', ' #fff']) {
    assert.strictEqual(toneOf(input), toneOf('#1a3c5e'));
  }
  const tone = toneOf('#abc');
  assert.deepEqual(toneVars('#abc'), {
    '--tone': tone.solid, '--tone-on': tone.onSolid, '--tone-icon': tone.icon, '--tone-soft': tone.soft,
    '--tone-ink': tone.ink, '--tone-bar': tone.bar, '--tone-soft-dark': tone.softDark,
    '--tone-ink-dark': tone.inkDark, '--tone-bar-dark': tone.barDark
  });
});
