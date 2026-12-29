import { addDaysToDateKey, dateKeyIST, todayDateKeyIST } from "@/lib/scoring";

export type CumulativeRange = "30d" | "90d" | "all";

export type CumulativePoint = {
  /** YYYY-MM-DD in Asia/Kolkata */
  date: string;
  /** Unique questions first solved on this IST date */
  dailyNew: number;
  /** Running lifetime cumulative total at end of this date */
  cumulative: number;
};

export type CumulativeSeriesResult = {
  range: CumulativeRange;
  points: CumulativePoint[];
  /** Total unique solved questions across all time (dated + undated) */
  lifetimeTotal: number;
  /** Total unique solved questions strictly with a reliable solve timestamp */
  datedTotal: number;
  /** Number of solved questions added inside the visible window */
  periodAdded: number;
  /** Lifetime total immediately BEFORE the visible window began */
  startingTotal: number;
  /** Solved questions missing a reliable timestamp (never fabricated on timeline) */
  undatedCount: number;
};

/**
 * Builds a monotonically non-decreasing cumulative step-line series of unique solved
 * questions by their earliest reliable IST solve date.
 * - Includes both LeetCode and GeeksforGeeks (deduplicated by `problem_key`).
 * - Repeated submissions / duplicate sync rows NEVER inflate any point.
 * - For `30d` and `90d`, starts from the user's ACTUAL lifetime cumulative total
 *   before the window (never resets Y-axis to zero).
 * - Solved records missing a valid `solved_at` are counted in `undatedCount` and
 *   never placed at fabricated historical dates.
 */
export function buildCumulativeSeries(
  questions: {
    problem_key: string;
    solved: boolean;
    solved_at?: string | null;
  }[],
  range: CumulativeRange = "30d",
  referenceDate: Date = new Date(),
): CumulativeSeriesResult {
  const todayIST = todayDateKeyIST(referenceDate);

  // Deduplicate by problem_key, keeping the earliest reliable IST solve date per unique question
  const earliestByKey = new Map<string, string | null>();
  for (const q of questions) {
    if (!q.solved) continue;
    let dKey: string | null = null;
    if (q.solved_at) {
      if (/^\d{4}-\d{2}-\d{2}$/.test(q.solved_at)) {
        dKey = q.solved_at;
      } else {
        const parsed = new Date(q.solved_at);
        if (!Number.isNaN(parsed.getTime())) {
          dKey = dateKeyIST(parsed);
        }
      }
    }
    const prev = earliestByKey.get(q.problem_key);
    if (prev === undefined) {
      earliestByKey.set(q.problem_key, dKey);
    } else if (dKey && (!prev || dKey < prev)) {
      earliestByKey.set(q.problem_key, dKey);
    }
  }

  const dailyCounts = new Map<string, number>();
  let undatedCount = 0;
  let earliestOverallDate: string | null = null;

  for (const dKey of earliestByKey.values()) {
    if (!dKey) {
      undatedCount += 1;
      continue;
    }
    dailyCounts.set(dKey, (dailyCounts.get(dKey) ?? 0) + 1);
    if (!earliestOverallDate || dKey < earliestOverallDate) {
      earliestOverallDate = dKey;
    }
  }

  const lifetimeTotal = earliestByKey.size;
  const datedTotal = lifetimeTotal - undatedCount;

  // Determine visible window start date in IST
  let windowStart: string;
  if (range === "30d") {
    windowStart = addDaysToDateKey(todayIST, -29);
  } else if (range === "90d") {
    windowStart = addDaysToDateKey(todayIST, -89);
  } else {
    windowStart = earliestOverallDate ?? todayIST;
  }

  if (windowStart > todayIST) windowStart = todayIST;

  // Starting cumulative total = all unique dated solves strictly BEFORE windowStart
  let startingTotal = 0;
  for (const [dKey, cnt] of dailyCounts.entries()) {
    if (dKey < windowStart) {
      startingTotal += cnt;
    }
  }

  const points: CumulativePoint[] = [];
  let running = startingTotal;
  let periodAdded = 0;

  let cursor = windowStart;
  let guard = 0;
  while (cursor <= todayIST && guard < 4000) {
    const dailyNew = dailyCounts.get(cursor) ?? 0;
    running += dailyNew;
    periodAdded += dailyNew;
    points.push({ date: cursor, dailyNew, cumulative: running });
    cursor = addDaysToDateKey(cursor, 1);
    guard += 1;
  }

  return {
    range,
    points,
    lifetimeTotal,
    datedTotal,
    periodAdded,
    startingTotal,
    undatedCount,
  };
}
