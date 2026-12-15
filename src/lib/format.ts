/** Числа как toLocaleString('en-US'): 12,345 и 1.5. */
export function fmt(n: number, fractionDigits = 0): string {
  const fixed = n.toFixed(fractionDigits);
  const [int, frac] = fixed.split('.');
  const grouped = int.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return frac ? `${grouped}.${frac}` : grouped;
}

/** «1 day» / «N days». */
export const daysShort = (n: number) => (n === 1 ? '1 day' : `${n} days`);

/** day / days. */
export const daysWord = (n: number) => (n === 1 ? 'day' : 'days');
