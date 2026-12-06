import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { measureText, wrapText } from '../src/fonts.js';

describe('measureText', () => {
  it('grows with string length and font size', () => {
    assert.ok(measureText('WWWWW', 'helvetica', 12) > measureText('iiiii', 'helvetica', 12));
    assert.equal(measureText('abc', 'helvetica', 20), measureText('abc', 'helvetica', 10) * 2);
  });

  it('measures bold at least as wide as regular', () => {
    assert.ok(measureText('Hello', 'helvetica-bold', 12) >= measureText('Hello', 'helvetica', 12));
  });

  it('measures Courier as fixed-width', () => {
    assert.equal(measureText('iiii', 'courier', 10), measureText('WWWW', 'courier', 10));
    assert.equal(measureText('x', 'courier', 10), 6);
  });

  it('throws for an unknown font', () => {
    assert.throws(() => measureText('x', 'nope', 12), /unknown font/);
  });
});

describe('wrapText', () => {
  it('keeps every line within the width', () => {
    const lines = wrapText(
      'The quick brown fox jumps over the lazy dog and keeps running',
      'helvetica',
      12,
      100,
    );
    assert.ok(lines.length > 1);
    for (const line of lines) {
      assert.ok(measureText(line, 'helvetica', 12) <= 100, `line too wide: ${line}`);
    }
    assert.equal(lines.join(' '), 'The quick brown fox jumps over the lazy dog and keeps running');
  });

  it('hard-splits a word wider than the line', () => {
    const lines = wrapText('supercalifragilisticexpialidocious', 'helvetica', 12, 60);
    assert.ok(lines.length > 1);
    for (const line of lines) assert.ok(measureText(line, 'helvetica', 12) <= 60);
    assert.equal(lines.join(''), 'supercalifragilisticexpialidocious');
  });

  it('returns one empty line for empty input', () => {
    assert.deepEqual(wrapText('', 'helvetica', 12, 100), ['']);
  });
});
