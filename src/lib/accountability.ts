import {
  addDaysToDateKey,
  getWeekBoundsIST,
  normalizeDateKey,
  todayDateKeyIST,
} from "@/lib/scoring";

export const MIN_DAILY_TARGET_POINTS = 3;
export const DEFAULT_DAILY_TARGET_POINTS = 3;

export type DailyTargetRow = {
  effective_date: string; // YYYY-MM-DD (IST)
  target_points: number;
};

export type DailyDifficultyBreakdown = {
  easy: number;
  medium: number;
  hard: number;
  missingDifficulty: number;
};

export type DayDataStatus =
  | "met"
  | "missed"
  | "pending"
  | "no_target"
  | "sync_incomplete"
  | "no_platform";

export type DailyEvaluation = {
  date: string;
  target: number | null;
  actual: number;
  weeklyPoint: 0 | 1;
  status: DayDataStatus;
  easyCount: number;
  mediumCount: number;
  hardCount: number;
  missingDifficultyCount: number;
  reason: string | null;
};

export type CandidateWeeklyInput = {
  id: string;
  display_name: string;
  leetcode_username: string;
  gfg_username: string;
  targets: DailyTargetRow[];
  workloadByDate: Record<string, number>;
  difficultyByDate?: Record<string, DailyDifficultyBreakdown>;
  /** Dates (YYYY-MM-DD) where a platform sync failed or could not be verified. */
  incompleteSyncDates?: Iterable<string>;
};

export type RankedWeeklyCandidate = {
  id: string;
  display_name: string;
  leetcode_username: string;
  gfg_username: string;
  hasPlatformConnected: boolean;
  weeklyPoints: number; // 0..7 consistency points
  completedDays: number;
  evaluatedDays: number;
  missedDays: number;
  missedActualWorkload: number;
  missedTargetWorkload: number;
  /** Weighted aggregate: (sum actual on missed / sum target on missed) * 100, or null if no missed days. */
  missedCompletionPct: number | null;
  /** Competition rank (1, 1, 3, ...). Perfect weeks always share rank 1. */
  rank: number;
  /** Bottom two ranking positions (including anyone tied at the cutoff). */
  hasConsequence: boolean;
  syncIncomplete: boolean;
  activeTargetToday: number | null;
  pendingTargetTomorrow: number | null;
  dailyBreakdown: DailyEvaluation[];
};

/**
 * Resolves the locked target active on `dateKey` (IST).
 * Rule: largest effective_date <= dateKey, floored at MIN_DAILY_TARGET_POINTS (3).
 * Defaults to DEFAULT_DAILY_TARGET_POINTS (3) if no target row exists yet.
 */
export function resolveTargetForDate(
  targets: DailyTargetRow[],
  dateKey: string,
): number {
  const normalizedTargetDate = normalizeDateKey(dateKey) ?? dateKey;
  let chosen: { date: string; target_points: number } | null = null;
  for (const row of targets) {
    const rowDate = normalizeDateKey(row.effective_date);
    if (!rowDate || !Number.isFinite(row.target_points) || row.target_points <= 0) continue;
    if (rowDate <= normalizedTargetDate) {
      if (!chosen || rowDate > chosen.date) {
        chosen = {
          date: rowDate,
          target_points: Math.max(MIN_DAILY_TARGET_POINTS, Number(row.target_points)),
        };
      }
    }
  }
  return chosen ? chosen.target_points : DEFAULT_DAILY_TARGET_POINTS;
}

/**
 * Evaluates a candidate's Monday–Sunday week in Asia/Kolkata.
 * Strict rules:
 * - Only first-solve workload counts (supplied in workloadByDate).
 * - Actual >= locked target => 1 weekly consistency point; otherwise 0. Max 7.
 * - Future days (date > todayIST) are 'pending' and not penalized.
 * - Incomplete sync dates are marked 'sync_incomplete' and NOT falsely penalized.
 * - Users with no connected platforms are marked 'no_platform' and NOT falsely penalized.
 */
export function evaluateCandidateWeek(
  candidate: CandidateWeeklyInput,
  weekStartInput: string,
  referenceDate: Date = new Date(),
): Omit<RankedWeeklyCandidate, "rank" | "hasConsequence"> {
  const { weekStart, days } = getWeekBoundsIST(weekStartInput);
  const todayIST = todayDateKeyIST(referenceDate);
  const tomorrowIST = addDaysToDateKey(todayIST, 1);
  const hasPlatformConnected = Boolean(
    candidate.leetcode_username?.trim() || candidate.gfg_username?.trim(),
  );
  const incompleteSet = new Set(candidate.incompleteSyncDates ?? []);

  let completedDays = 0;
  let evaluatedDays = 0;
  let missedDays = 0;
  let missedActualWorkload = 0;
  let missedTargetWorkload = 0;
  let syncIncomplete = false;

  const dailyBreakdown: DailyEvaluation[] = days.map((date) => {
    const target = resolveTargetForDate(candidate.targets, date);
    const actual = Number(candidate.workloadByDate[date] ?? 0);
    const diff = candidate.difficultyByDate?.[date] ?? {
      easy: 0,
      medium: 0,
      hard: 0,
      missingDifficulty: 0,
    };
    const baseDiag = {
      easyCount: diff.easy,
      mediumCount: diff.medium,
      hardCount: diff.hard,
      missingDifficultyCount: diff.missingDifficulty,
    };

    if (!hasPlatformConnected) {
      return {
        date,
        target,
        actual,
        weeklyPoint: 0,
        status: "no_platform",
        ...baseDiag,
        reason: "No connected LeetCode or GeeksforGeeks profile.",
      };
    }

    if (target === null) {
      return {
        date,
        target: null,
        actual,
        weeklyPoint: 0,
        status: "no_target",
        ...baseDiag,
        reason: "No effective daily target configured for this date.",
      };
    }

    if (date > todayIST) {
      return {
        date,
        target,
        actual,
        weeklyPoint: 0,
        status: "pending",
        ...baseDiag,
        reason: "Future calendar day (IST).",
      };
    }

    // IMPORTANT: If the user already proved actual >= target via verified solves,
    // award the completed day EVEN IF a later sync run failed!
    if (actual >= target) {
      evaluatedDays += 1;
      completedDays += 1;
      return {
        date,
        target,
        actual,
        weeklyPoint: 1,
        status: "met",
        ...baseDiag,
        reason: null,
      };
    }

    if (incompleteSet.has(date)) {
      syncIncomplete = true;
      return {
        date,
        target,
        actual,
        weeklyPoint: 0,
        status: "sync_incomplete",
        ...baseDiag,
        reason: "Platform sync failed on this date; day not penalized.",
      };
    }

    evaluatedDays += 1;
    missedDays += 1;
    missedActualWorkload += actual;
    missedTargetWorkload += target;
    return {
      date,
      target,
      actual,
      weeklyPoint: 0,
      status: "missed",
      ...baseDiag,
      reason:
        diff.missingDifficulty > 0
          ? `Workload ${actual}/${target} (${diff.missingDifficulty} solve(s) missing verified difficulty).`
          : `Workload ${actual}/${target} pts below daily target.`,
    };
  });

  const missedCompletionPct =
    missedDays > 0 && missedTargetWorkload > 0
      ? Number(((missedActualWorkload / missedTargetWorkload) * 100).toFixed(2))
      : null;

  const activeTargetToday = resolveTargetForDate(candidate.targets, todayIST);
  const pendingRow = candidate.targets.find((row) => row.effective_date === tomorrowIST);
  const pendingTargetTomorrow = pendingRow
    ? Math.max(MIN_DAILY_TARGET_POINTS, pendingRow.target_points)
    : null;

  // Keep reference to weekStart clean for downstream callers
  void weekStart;

  return {
    id: candidate.id,
    display_name: candidate.display_name,
    leetcode_username: candidate.leetcode_username,
    gfg_username: candidate.gfg_username,
    hasPlatformConnected,
    weeklyPoints: Math.min(7, completedDays),
    completedDays,
    evaluatedDays,
    missedDays,
    missedActualWorkload,
    missedTargetWorkload,
    missedCompletionPct,
    syncIncomplete,
    activeTargetToday,
    pendingTargetTomorrow,
    dailyBreakdown,
  };
}

/**
 * Compares two evaluated candidates under the strict priority rules:
 * 1. Completed target-days (higher wins). 7/7 always beats <7.
 * 2. Weighted aggregate missed-day completion % (higher wins).
 *    Note: 0 missed days beats any missed day via rule #1 for equal completed days.
 * 3. Exact ties return 0 (share same competition rank).
 */
export function compareWeeklyCandidates(
  a: Pick<RankedWeeklyCandidate, "completedDays" | "missedCompletionPct">,
  b: Pick<RankedWeeklyCandidate, "completedDays" | "missedCompletionPct">,
): number {
  if (b.completedDays !== a.completedDays) {
    return b.completedDays - a.completedDays;
  }
  const aPct = a.missedCompletionPct ?? (a.completedDays > 0 ? 100 : -1);
  const bPct = b.missedCompletionPct ?? (b.completedDays > 0 ? 100 : -1);
  if (Math.abs(bPct - aPct) > 1e-9) {
    return bPct - aPct;
  }
  return 0;
}

/**
 * Ranks all candidates for a week using competition ranking (1, 1, 3, ...)
 * and flags the bottom two ranking positions (including anyone tied at the cutoff).
 */
export function rankWeeklyLeaderboard(
  candidates: CandidateWeeklyInput[],
  weekStartInput: string,
  referenceDate: Date = new Date(),
): RankedWeeklyCandidate[] {
  const evaluated = candidates.map((c) =>
    evaluateCandidateWeek(c, weekStartInput, referenceDate),
  );

  evaluated.sort((a, b) => {
    const cmp = compareWeeklyCandidates(a, b);
    if (cmp !== 0) return cmp;
    return a.display_name.localeCompare(b.display_name);
  });

  // Assign competition ranking: exact ties share the same rank
  const withRanks: RankedWeeklyCandidate[] = evaluated.map((item, idx) => {
    let rank = 1;
    if (idx > 0) {
      const prev = evaluated[idx - 1];
      if (compareWeeklyCandidates(item, prev) === 0) {
        // Same as previous
        rank = 0; // placeholder filled below
      } else {
        rank = idx + 1;
      }
    }
    return { ...item, rank, hasConsequence: false };
  });

  for (let i = 1; i < withRanks.length; i += 1) {
    if (withRanks[i].rank === 0) {
      withRanks[i].rank = withRanks[i - 1].rank;
    }
  }

  // Determine bottom two distinct ranking positions among candidates who actually participated
  // (connected platform & at least one configured target). Everyone tied at those bottom
  // two ranks — including anyone crossing the cutoff — receives the friendly treat consequence.
  const eligibleRanks = Array.from(
    new Set(
      withRanks
        .filter((c) => c.hasPlatformConnected && c.evaluatedDays > 0)
        .map((c) => c.rank),
    ),
  ).sort((a, b) => b - a); // descending (worst rank first)

  // Only flag consequences if there are more than 2 distinct candidates evaluated,
  // or if there are at least 2 distinct ranks? Let's flag the bottom 2 distinct ranks
  // (if >= 3 candidates exist, or if 1-2 ranks exist we still mark the bottom positions).
  // Rule: "The lowest two ranking positions are subject to the agreed treat consequence.
  // If multiple candidates share a position at the bottom, everyone tied at that position faces
  // the consequence. If a tie crosses the cutoff for the bottom two positions, include everyone
  // tied at the cutoff."
  // Wait: if everyone tied for #1 (perfect week), nobody should be flagged as "bottom treat" unless
  // we distinguish. Let's check: if eligibleRanks.length <= 1 and all completed 7/7, don't penalize!
  const allPerfect = withRanks
    .filter((c) => c.hasPlatformConnected && c.evaluatedDays > 0)
    .every((c) => c.completedDays === 7);

  if (!allPerfect && eligibleRanks.length >= 2) {
    // Take the bottom 2 ranks, OR if the very bottom rank already has >=2 tied people,
    // wait: the rule says "lowest two ranking positions" — e.g. if ranks are [1, 2, 3, 4],
    // positions 3 and 4 get consequence. If ranks are [1, 2, 3, 3], lowest two positions are
    // rank 2 and rank 3 (or wait: index-based bottom-2 cutoff!).
    // With index-based cutoff on sorted list:
    const eligible = withRanks.filter((c) => c.hasPlatformConnected && c.evaluatedDays > 0);
    if (eligible.length > 0) {
      const cutoffIndex = Math.max(0, eligible.length - 2);
      const cutoffRank = eligible[cutoffIndex].rank;
      for (const item of withRanks) {
        if (
          item.hasPlatformConnected &&
          item.evaluatedDays > 0 &&
          item.completedDays < 7 &&
          item.rank >= cutoffRank
        ) {
          item.hasConsequence = true;
        }
      }
    }
  } else if (!allPerfect && eligibleRanks.length === 1) {
    // All eligible candidates are tied below perfect; everyone tied at bottom shares it
    const bottomRank = eligibleRanks[0];
    for (const item of withRanks) {
      if (item.hasPlatformConnected && item.evaluatedDays > 0 && item.rank === bottomRank) {
        item.hasConsequence = true;
      }
    }
  }

  return withRanks;
}
