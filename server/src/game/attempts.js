export const MAX_ATTEMPTS = 3;

export function getAttemptOutcome(correct, attemptsUsed) {
  if (typeof correct !== 'boolean') {
    throw new TypeError('correct must be a boolean.');
  }
  if (!Number.isInteger(attemptsUsed) || attemptsUsed < 0 || attemptsUsed >= MAX_ATTEMPTS) {
    throw new RangeError(`attemptsUsed must be an integer from 0 to ${MAX_ATTEMPTS - 1}.`);
  }

  const nextAttemptsUsed = attemptsUsed + 1;
  return {
    attemptsUsed: nextAttemptsUsed,
    attemptsRemaining: MAX_ATTEMPTS - nextAttemptsUsed,
    completed: correct || nextAttemptsUsed === MAX_ATTEMPTS,
  };
}
