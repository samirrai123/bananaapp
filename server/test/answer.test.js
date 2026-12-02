import test from 'node:test';
import assert from 'node:assert/strict';
import { parseAnswer } from '../src/game/answer.js';

test('parseAnswer accepts whole numbers from zero through six digits', () => {
  assert.equal(parseAnswer(0), 0);
  assert.equal(parseAnswer('42'), 42);
  assert.equal(parseAnswer('999999'), 999999);
});

test('parseAnswer rejects empty, fractional, negative, and oversized answers', () => {
  for (const value of ['', '1.5', '-2', '1000000', 1.5, -2, 1000000, null]) {
    assert.equal(parseAnswer(value), null, `expected ${String(value)} to be rejected`);
  }
});
