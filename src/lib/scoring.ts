export const IST_TIMEZONE = "Asia/Kolkata";

export type ScoreDifficulty = "Easy" | "Medium" | "Hard";

export type ScoreBreakdownInput = {
  solved_count?: number;
  solved_this_week?: number;
  easy_count?: number;
  medium_count?: number;
  hard_count?: number;
  weekly_easy?: number;
  weekly_medium?: number;
  weekly_hard?: number;
  streak?: number;
  score?: number;
  weekly_score?: number;
  missing_difficulty_count?: number;
};

/**
 * Unified difficulty weights for BOTH overall cumulative scoring and daily workload points.
 * Identical for LeetCode and GeeksforGeeks.
 */
export const DIFFICULTY_POINTS: Record<ScoreDifficulty, number> = {
  Easy: 1,
  Medium: 3,
  Hard: 5,
};

export const SCORE_WEIGHTS = {
  easy: DIFFICULTY_POINTS.Easy,
  medium: DIFFICULTY_POINTS.Medium,
  hard: DIFFICULTY_POINTS.Hard,
  maxWeeklyPoints: 7,
} as const;

export function normalizeDifficulty(difficulty: string | null | undefined): ScoreDifficulty | null {
  if (typeof difficulty !== "string") return null;
  const normalized = difficulty.trim().toLowerCase();
  if (normalized === "easy") return "Easy";
  if (normalized === "medium") return "Medium";
  if (normalized === "hard") return "Hard";
  return null;
}

export function pointsForDifficulty(difficulty: string | null | undefined): number {
  const norm = normalizeDifficulty(difficulty);
  if (norm === "Easy") return DIFFICULTY_POINTS.Easy;
  if (norm === "Medium") return DIFFICULTY_POINTS.Medium;
  if (norm === "Hard") return DIFFICULTY_POINTS.Hard;
  return 0;
}

export function isValidDifficulty(difficulty: string | null | undefined): difficulty is ScoreDifficulty {
  return normalizeDifficulty(difficulty) !== null;
}

/**
 * Safely converts a Postgres DATE/TIMESTAMPTZ/Date/ISO string into `YYYY-MM-DD`.
 * Never throws `.slice is not a function` when a driver returns a Date instance.
 */
export function normalizeDateKey(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (/^\d{4}-\d{2}-\d{2}/.test(trimmed)) return trimmed.slice(0, 10);
    const parsed = new Date(trimmed);
    return Number.isNaN(parsed.getTime()) ? null : dateKeyIST(parsed);
  }
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? null : dateKeyIST(value);
  }
  return null;
}

/**
 * Returns YYYY-MM-DD in Asia/Kolkata (IST) for any Date or ISO timestamp.
 */
export function dateKeyIST(reference: Date | string = new Date()): string {
  const date = typeof reference === "string" ? new Date(reference) : reference;
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: IST_TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

export function todayDateKeyIST(reference: Date = new Date()): string {
  return dateKeyIST(reference);
}

export function addDaysToDateKey(dateKey: string, days: number): string {
  const cursor = new Date(`${dateKey}T12:00:00Z`);
  cursor.setUTCDate(cursor.getUTCDate() + days);
  return cursor.toISOString().slice(0, 10);
}

export function tomorrowDateKeyIST(reference: Date = new Date()): string {
  return addDaysToDateKey(todayDateKeyIST(reference), 1);
}

/**
 * Returns the Monday (weekStart) and Sunday (weekEnd) YYYY-MM-DD bounds
 * in Asia/Kolkata containing the given dateKey or Date.
 */
export function getWeekBoundsIST(reference: Date | string = new Date()): {
  weekStart: string;
  weekEnd: string;
  days: string[];
} {
  const key = typeof reference === "string" && /^\d{4}-\d{2}-\d{2}$/.test(reference)
    ? reference
    : dateKeyIST(reference);
  const cursor = new Date(`${key}T12:00:00Z`);
  const dayOfWeek = cursor.getUTCDay(); // 0 = Sun, 1 = Mon, ..., 6 = Sat
  const diffToMonday = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
  const weekStart = addDaysToDateKey(key, diffToMonday);
  const days = Array.from({ length: 7 }, (_, i) => addDaysToDateKey(weekStart, i));
  return {
    weekStart,
    weekEnd: days[6],
    days,
  };
}

/**
 * Counts consecutive active solving days ending today (or yesterday in Asia/Kolkata).
 */
export function computeStreakFromDates(dateKeys: Iterable<string>, reference: Date = new Date()): number {
  const active = new Set(dateKeys);
  if (active.size === 0) return 0;

  const cursor = new Date(`${todayDateKeyIST(reference)}T12:00:00Z`);
  let key = cursor.toISOString().slice(0, 10);

  if (!active.has(key)) {
    cursor.setUTCDate(cursor.getUTCDate() - 1);
    key = cursor.toISOString().slice(0, 10);
    if (!active.has(key)) return 0;
  }

  let streak = 0;
  while (active.has(key)) {
    streak += 1;
    cursor.setUTCDate(cursor.getUTCDate() - 1);
    key = cursor.toISOString().slice(0, 10);
  }
  return streak;
}

/**
 * Cumulative overall points formula:
 * Overall points = (Easy × 1) + (Medium × 3) + (Hard × 5)
 * Never resets weekly. Missing difficulties contribute 0 and are never guessed.
 */
export function computeAllTimeScore(member: ScoreBreakdownInput): number {
  const total =
    (member.easy_count ?? 0) * SCORE_WEIGHTS.easy +
    (member.medium_count ?? 0) * SCORE_WEIGHTS.medium +
    (member.hard_count ?? 0) * SCORE_WEIGHTS.hard;
  return Number(total);
}

/**
 * Weekly workload points (sum of difficulty weights for first-time solves this week).
 * NOTE: Weekly *consistency* points (0..7) are separate and computed in accountability.ts.
 */
export function computeWeeklyWorkload(member: ScoreBreakdownInput): number {
  return (
    (member.weekly_easy ?? 0) * SCORE_WEIGHTS.easy +
    (member.weekly_medium ?? 0) * SCORE_WEIGHTS.medium +
    (member.weekly_hard ?? 0) * SCORE_WEIGHTS.hard
  );
}

export function computeWeeklyScore(member: ScoreBreakdownInput): number {
  if (typeof member.weekly_score === "number") return member.weekly_score;
  return computeWeeklyWorkload(member);
}

/**
 * Deterministic staircase card height derived solely from final competition rank.
 * Equal ranks ALWAYS receive identical heights; lower ranks step down progressively.
 * Never depends on array index, card position, or number of displayed cards.
 */
export const LEADERBOARD_CARD_HEIGHT_MAX = 416;
export const LEADERBOARD_CARD_HEIGHT_MIN = 316;
export const LEADERBOARD_CARD_HEIGHT_STEP = 26;

export function computeCardHeightForRank(rank: number): number {
  const safeRank = Math.max(1, Math.floor(Number.isFinite(rank) ? rank : 1));
  return Math.max(
    LEADERBOARD_CARD_HEIGHT_MIN,
    Math.round(LEADERBOARD_CARD_HEIGHT_MAX - (safeRank - 1) * LEADERBOARD_CARD_HEIGHT_STEP),
  );
}
