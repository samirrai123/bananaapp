export function parseAnswer(value) {
  if (typeof value === 'number') {
    return Number.isInteger(value) && value >= 0 && value <= 999999 ? value : null;
  }
  if (typeof value !== 'string' || !/^\d{1,6}$/.test(value)) return null;
  return Number(value);
}
