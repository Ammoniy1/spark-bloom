import { pointsFor, todayISO } from './sparkLogic';

/** Минимум шагов в день, чтобы огонёк с другом не погас. */
export const FRIEND_STREAK_MIN_STEPS = 3000;

export interface DayStat {
  steps: number;
  runSteps: number;
  togetherSteps?: number;
}
export type Days = Record<string, DayStat>;

export interface Player {
  uid: string;
  name: string;
  days: Days;
}

const shift = (iso: string, n: number) => {
  const [y, m, d] = iso.split('-').map(Number);
  return todayISO(new Date(y, m - 1, d + n));
};

const active = (d?: DayStat) => (d?.steps ?? 0) >= FRIEND_STREAK_MIN_STEPS;

/**
 * Огонёк как в TikTok: сколько дней подряд ОБА прошли хотя бы 3 000 шагов.
 * Сегодня считается, если оба уже прошли; если ещё нет — огонёк не гаснет до конца дня.
 */
export function friendStreak(a: Days, b: Days, today = todayISO()): number {
  let n = 0;
  if (active(a[today]) && active(b[today])) n++;
  for (let d = shift(today, -1), i = 0; i < 1000; d = shift(d, -1), i++) {
    if (active(a[d]) && active(b[d])) n++;
    else break;
  }
  return n;
}

/** Нужно ли сегодня ещё пройтись, чтобы сохранить огонёк (кто из пары не дошёл). */
export function streakAtRisk(a: Days, b: Days, today = todayISO()) {
  return { me: !active(a[today]), friend: !active(b[today]) };
}

/** Понедельник текущей недели (локально). */
export function weekStart(today = todayISO()): string {
  const [y, m, d] = today.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  const back = (dt.getDay() + 6) % 7; // пн = 0
  return shift(today, -back);
}

export const dayPoints = (s?: DayStat) =>
  s ? pointsFor(s.steps, s.runSteps, s.togetherSteps ?? 0) : 0;

/** Очки с понедельника по сегодня. */
export function weekPoints(days: Days, today = todayISO()): number {
  let sum = 0;
  for (let d = weekStart(today); d <= today; d = shift(d, 1)) sum += dayPoints(days[d]);
  return sum;
}

/** Таблица лиги: по очкам за неделю, по убыванию. */
export function leagueTable(players: Player[], today = todayISO()) {
  return players
    .map(p => ({ uid: p.uid, name: p.name, points: weekPoints(p.days, today) }))
    .sort((x, y) => y.points - x.points || x.name.localeCompare(y.name));
}

/** Счёт командного батла: сумма очков участников за неделю. */
export function teamScore(team: Player[], today = todayISO()) {
  return team.reduce((s, p) => s + weekPoints(p.days, today), 0);
}

/** Дней до конца недели (воскресенье включительно). */
export function daysLeftInWeek(today = todayISO()): number {
  const [y, m, d] = today.split('-').map(Number);
  const dow = (new Date(y, m - 1, d).getDay() + 6) % 7;
  return 6 - dow;
}

/** Код друга/лиги: 6 символов без похожих (0/O, 1/I). */
export function makeCode(rnd: () => number = Math.random): string {
  const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let s = '';
  for (let i = 0; i < 6; i++) s += A[Math.floor(rnd() * A.length)];
  return s;
}
