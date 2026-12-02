import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculatePoints,
  getStreakMultiplier,
  getTimeBonus,
  MAX_SPEED_BONUS,
} from '../src/game/scoring.js';

test('getTimeBonus decays from 50 to zero over the first minute', () => {
  assert.equal(getTimeBonus(0), 50);
  assert.equal(getTimeBonus(30_000), 25);
  assert.equal(getTimeBonus(59_999), 1);
  assert.equal(getTimeBonus(60_000), 0);
  assert.equal(getTimeBonus(90_000), 0);
  assert.equal(getTimeBonus(-1), MAX_SPEED_BONUS);
});

test('getStreakMultiplier increases at two and three consecutive wins, capped at 2x', () => {
  assert.equal(getStreakMultiplier(0), 1);
  assert.equal(getStreakMultiplier(1), 1);
  assert.equal(getStreakMultiplier(2), 1.5);
  assert.equal(getStreakMultiplier(3), 2);
  assert.equal(getStreakMultiplier(10), 2);
});

test('calculatePoints applies the speed bonus before the streak multiplier', () => {
  assert.equal(calculatePoints({ timeBonus: 0, streak: 1 }), 100);
  assert.equal(calculatePoints({ timeBonus: 50, streak: 1 }), 150);
  assert.equal(calculatePoints({ timeBonus: 50, streak: 2 }), 225);
  assert.equal(calculatePoints({ timeBonus: 50, streak: 3 }), 300);
  assert.equal(calculatePoints({ timeBonus: 1, streak: 2 }), 151);
});
