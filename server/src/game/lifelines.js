const MAX_ANSWER = 999999;

function assertValidSolution(solution) {
  if (!Number.isInteger(solution) || solution < 0 || solution > MAX_ANSWER) {
    throw new RangeError('solution must be a whole number from 0 to 999999.');
  }
}

export function createAnswerHint(solution) {
  assertValidSolution(solution);
  const digits = String(solution).length;
  const parity = solution % 2 === 0 ? 'even' : 'odd';
  return `The answer is a ${digits}-digit ${parity} number.`;
}

export function createFiftyFiftyChoices(solution, random = Math.random) {
  assertValidSolution(solution);
  const offset = Math.floor(random() * 9) + 1;
  const candidates = [solution - offset, solution + offset]
    .filter((candidate) => candidate >= 0 && candidate <= MAX_ANSWER);
  const incorrectAnswer = candidates[Math.floor(random() * candidates.length)];
  return random() < 0.5
    ? [solution, incorrectAnswer]
    : [incorrectAnswer, solution];
}
