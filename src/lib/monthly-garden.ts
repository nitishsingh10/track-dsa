import { dateKeyIST, todayDateKeyIST } from "@/lib/scoring";

export type MonthlyGardenDay = {
  /** YYYY-MM-DD in Asia/Kolkata */
  date: string;
  /** 1..31 */
  dayOfMonth: number;
  /** 0 (Sun) .. 6 (Sat) */
  weekday: number;
  /** Number of unique questions first solved on this IST calendar date */
  count: number;
  /** 0..4 green/teal intensity bucket */
  level: 0 | 1 | 2 | 3 | 4;
  isToday: boolean;
  isFuture: boolean;
};

export type MonthlyGardenData = {
  year: number;
  monthIndex: number; // 0..11
  monthLabel: string; // e.g. "December 2026"
  /** Number of empty leading cells so day 1 aligns under the right weekday (Mon = 0 .. Sun = 6) */
  leadingEmptyCells: number;
  daysInMonth: number;
  totalSolvedInMonth: number;
  activeDaysInMonth: number;
  todayIST: string;
  days: MonthlyGardenDay[];
};

export function intensityLevel(count: number): 0 | 1 | 2 | 3 | 4 {
  if (count <= 0) return 0;
  if (count === 1) return 1;
  if (count === 2) return 2;
  if (count <= 4) return 3;
  return 4;
}

export function daysInCalendarMonth(year: number, monthIndex: number): number {
  return new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate();
}

/**
 * Counts unique solved questions per IST calendar date.
 * Deduplicates by `problem_key` so repeated platform syncs never inflate daily counts.
 * If `currentUserId` is supplied on records with `user_id`, excludes other users' solves.
 */
export function countUniqueSolvesByDateIST(
  questions: {
    problem_key: string;
    solved: boolean;
    solved_at?: string | null;
    user_id?: string | null;
  }[],
  currentUserId?: string | null,
): Map<string, number> {
  const seenKeys = new Set<string>();
  const counts = new Map<string, number>();

  for (const q of questions) {
    if (!q.solved || !q.solved_at) continue;
    if (currentUserId && q.user_id && q.user_id !== currentUserId) continue;
    if (seenKeys.has(q.problem_key)) continue;

    const parsed = new Date(q.solved_at);
    if (Number.isNaN(parsed.getTime())) continue;

    seenKeys.add(q.problem_key);
    const key = /^\d{4}-\d{2}-\d{2}$/.test(q.solved_at)
      ? q.solved_at
      : dateKeyIST(parsed);
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }

  return counts;
}

/**
 * Builds the compact calendar-month solving garden for the current month in Asia/Kolkata.
 * Weekday grid starts on Monday (Mon=0 ... Sun=6) for crisp calendar alignment.
 */
export function buildMonthlyGarden(
  questions: {
    problem_key: string;
    solved: boolean;
    solved_at?: string | null;
    user_id?: string | null;
  }[],
  reference: Date = new Date(),
  currentUserId?: string | null,
): MonthlyGardenData {
  const todayIST = todayDateKeyIST(reference);
  const year = Number(todayIST.slice(0, 4));
  const monthIndex = Number(todayIST.slice(5, 7)) - 1;
  const daysInMonth = daysInCalendarMonth(year, monthIndex);

  const firstDayDate = new Date(Date.UTC(year, monthIndex, 1, 12, 0, 0));
  const firstWeekdaySun0 = firstDayDate.getUTCDay(); // 0=Sun..6=Sat
  const leadingEmptyCells = (firstWeekdaySun0 + 6) % 7; // Mon=0..Sun=6

  const monthLabel = new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    month: "long",
    year: "numeric",
  }).format(firstDayDate);

  const countsByDate = countUniqueSolvesByDateIST(questions, currentUserId);
  const monthPrefix = `${year}-${String(monthIndex + 1).padStart(2, "0")}`;

  let totalSolvedInMonth = 0;
  let activeDaysInMonth = 0;
  const days: MonthlyGardenDay[] = [];

  for (let d = 1; d <= daysInMonth; d += 1) {
    const dateKey = `${monthPrefix}-${String(d).padStart(2, "0")}`;
    const weekday = new Date(Date.UTC(year, monthIndex, d, 12, 0, 0)).getUTCDay();
    const count = countsByDate.get(dateKey) ?? 0;
    if (count > 0) {
      totalSolvedInMonth += count;
      activeDaysInMonth += 1;
    }
    days.push({
      date: dateKey,
      dayOfMonth: d,
      weekday,
      count,
      level: intensityLevel(count),
      isToday: dateKey === todayIST,
      isFuture: dateKey > todayIST,
    });
  }

  return {
    year,
    monthIndex,
    monthLabel,
    leadingEmptyCells,
    daysInMonth,
    totalSolvedInMonth,
    activeDaysInMonth,
    todayIST,
    days,
  };
}
