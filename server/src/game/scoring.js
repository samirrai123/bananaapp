export const POINTS_PER_WIN = 100;
export const MAX_SPEED_BONUS = 50;
export const SPEED_BONUS_DURATION_MS = 60_000;

export function getTimeBonus(elapsedMs) {
  if (!Number.isFinite(elapsedMs)) {
    throw new TypeError('elapsedMs must be a finite number.');
  }

  const bonusStepMs = SPEED_BONUS_DURATION_MS / MAX_SPEED_BONUS;
  return Math.max(0, MAX_SPEED_BONUS - Math.floor(Math.max(0, elapsedMs) / bonusStepMs));
}

export function getStreakMultiplier(streak) {
  if (!Number.isInteger(streak) || streak < 0) {
    throw new RangeError('streak must be a non-negative integer.');
  }

  if (streak >= 3) return 2;
  if (streak === 2) return 1.5;
  return 1;
}

export function calculatePoints({ timeBonus, streak }) {
  if (!Number.isInteger(timeBonus) || timeBonus < 0 || timeBonus > MAX_SPEED_BONUS) {
    throw new RangeError(`timeBonus must be an integer from 0 to ${MAX_SPEED_BONUS}.`);
  }

  return Math.floor((POINTS_PER_WIN + timeBonus) * getStreakMultiplier(streak));
}
