import { daysLeftInWeek, friendStreak, leagueTable, makeCode, teamScore, weekPoints, weekStart } from '../src/lib/battle';

const day = (steps: number, runSteps = 0) => ({ steps, runSteps });

test('огонёк с другом', () => {
  const a = { '2026-12-12': day(4000), '2026-12-13': day(5000), '2026-12-14': day(3500), '2026-12-15': day(100) };
  const b = { '2026-12-12': day(9000), '2026-12-13': day(3000), '2026-12-14': day(8000), '2026-12-15': day(6000) };
  expect(friendStreak(a, b, '2026-12-15')).toBe(3); // сегодня я ещё не дошёл — огонёк живой
  expect(friendStreak({ ...a, '2026-12-15': day(3000) }, b, '2026-12-15')).toBe(4);
  expect(friendStreak({ ...a, '2026-12-13': day(10) }, b, '2026-12-15')).toBe(1);
  expect(friendStreak({}, b, '2026-12-15')).toBe(0);
});

test('неделя и очки', () => {
  expect(weekStart('2026-12-15')).toBe('2026-12-14'); // вт → пн
  expect(weekStart('2026-12-14')).toBe('2026-12-14');
  expect(weekStart('2026-12-20')).toBe('2026-12-14'); // вс
  expect(daysLeftInWeek('2026-12-20')).toBe(0);
  const d = { '2026-12-13': day(10000), '2026-12-14': day(1000), '2026-12-15': day(1000, 500) };
  expect(weekPoints(d, '2026-12-15')).toBe(10 + 15);
});

test('лига и команды', () => {
  const p = (uid: string, steps: number) => ({ uid, name: uid, days: { '2026-12-15': day(steps) } });
  const t = leagueTable([p('a', 1000), p('b', 5000), p('c', 3000)], '2026-12-15');
  expect(t.map(r => r.uid)).toEqual(['b', 'c', 'a']);
  expect(teamScore([p('a', 1000), p('b', 5000)], '2026-12-15')).toBe(60);
  expect(makeCode(() => 0)).toBe('AAAAAA');
});
