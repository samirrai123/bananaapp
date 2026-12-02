import test from 'node:test';
import assert from 'node:assert/strict';
import { getAttemptOutcome, MAX_ATTEMPTS } from '../src/game/attempts.js';
import { createAnswerHint, createFiftyFiftyChoices } from '../src/game/lifelines.js';

test('wrong answers consume one heart and the third miss ends the puzzle', () => {
  assert.deepEqual(getAttemptOutcome(false, 0), {
    attemptsUsed: 1,
    attemptsRemaining: 2,
    completed: false,
  });
  assert.deepEqual(getAttemptOutcome(false, 1), {
    attemptsUsed: 2,
    attemptsRemaining: 1,
    completed: false,
  });
  assert.deepEqual(getAttemptOutcome(false, 2), {
    attemptsUsed: MAX_ATTEMPTS,
    attemptsRemaining: 0,
    completed: true,
  });
});

test('a correct answer ends the puzzle while hearts remain', () => {
  assert.deepEqual(getAttemptOutcome(true, 0), {
    attemptsUsed: 1,
    attemptsRemaining: 2,
    completed: true,
  });
});

test('answer hints describe parity and digit count without returning the answer', () => {
  assert.equal(createAnswerHint(42), 'The answer is a 2-digit even number.');
  assert.equal(createAnswerHint(7), 'The answer is a 1-digit odd number.');
  assert.equal(createAnswerHint(0), 'The answer is a 1-digit even number.');
});

test('50:50 choices contain one correct answer and one valid distractor', () => {
  for (const solution of [0, 42, 999999]) {
    const choices = createFiftyFiftyChoices(solution, () => 0);
    assert.equal(choices.length, 2);
    assert.equal(new Set(choices).size, 2);
    assert.equal(choices.filter((choice) => choice === solution).length, 1);
    assert.ok(choices.every((choice) => Number.isInteger(choice) && choice >= 0 && choice <= 999999));
  }
});

test('lifeline helpers reject invalid solutions', () => {
  for (const solution of [-1, 1000000, 1.5, NaN]) {
    assert.throws(() => createAnswerHint(solution), RangeError);
    assert.throws(() => createFiftyFiftyChoices(solution), RangeError);
  }
});
