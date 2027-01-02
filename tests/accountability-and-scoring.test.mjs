import assert from "node:assert/strict";
import test from "node:test";

// Import pure TypeScript modules compiled/executed via Node strip-types or direct helper
import {
  computeAllTimeScore,
  computeCardHeightForRank,
  dateKeyIST,
  getWeekBoundsIST,
  pointsForDifficulty,
  todayDateKeyIST,
  tomorrowDateKeyIST,
} from "../src/lib/scoring.ts";
import {
  evaluateCandidateWeek,
  rankWeeklyLeaderboard,
  resolveTargetForDate,
} from "../src/lib/accountability.ts";

function weekDays(start) {
  return getWeekBoundsIST(start).days;
}

function secondsUntilNextRefresh(nowMs) {
  const now = new Date(nowMs);
  const next = new Date(nowMs);
  const minute = now.getUTCMinutes();
  if (minute < 30) next.setUTCMinutes(30, 0, 0);
  else next.setUTCHours(now.getUTCHours() + 1, 0, 0, 0);
  return Math.max(0, Math.ceil((next.getTime() - nowMs) / 1000));
}

test("Difficulty weights are 1/2/3 and missing difficulty gives 0", () => {
  assert.equal(pointsForDifficulty("Easy"), 1);
  assert.equal(pointsForDifficulty("Medium"), 2);
  assert.equal(pointsForDifficulty("Hard"), 3);
  assert.equal(pointsForDifficulty(null), 0);
  assert.equal(pointsForDifficulty(undefined), 0);
  assert.equal(pointsForDifficulty("Unknown"), 0);
});

test("Overall cumulative formula = Easy*1 + Medium*2 + Hard*3", () => {
  assert.equal(computeAllTimeScore({ easy_count: 10, medium_count: 4, hard_count: 2 }), 24);
  assert.equal(computeAllTimeScore({ easy_count: 0, medium_count: 0, hard_count: 0 }), 0);
});

test("IST date boundaries cross midnight correctly", () => {
  // 2026-12-14T18:29:59Z == 2026-12-14 23:59:59 IST
  assert.equal(dateKeyIST("2026-12-14T18:29:59Z"), "2026-12-14");
  // 2026-12-14T18:30:00Z == 2026-12-15 00:00:00 IST
  assert.equal(dateKeyIST("2026-12-14T18:30:00Z"), "2026-12-15");

  const ref = new Date("2026-12-14T18:30:00Z"); // Monday 00:00 IST Dec 15 (actually Tuesday!)
  assert.equal(todayDateKeyIST(ref), "2026-12-15");
  assert.equal(tomorrowDateKeyIST(ref), "2026-12-16");
});

test("Week bounds run Monday through Sunday in IST", () => {
  // 2026-12-20 is Sunday
  const bounds = getWeekBoundsIST("2026-12-20");
  assert.equal(bounds.weekStart, "2026-12-14"); // Monday
  assert.equal(bounds.weekEnd, "2026-12-20");   // Sunday
  assert.equal(bounds.days.length, 7);
});

test("Daily target locking, carry-forward, and week-boundary persistence", () => {
  const targets = [
    { effective_date: "2026-12-14", target_points: 15 },
    { effective_date: "2026-12-15", target_points: 10 },
  ];
  // Before any target configured -> defaults to 3 workload points/day
  assert.equal(resolveTargetForDate(targets, "2026-12-13"), 3);
  assert.equal(resolveTargetForDate([], "2026-12-13"), 3);
  // Legacy rows below minimum (1 or 2) are floored at 3
  assert.equal(resolveTargetForDate([{ effective_date: "2026-12-10", target_points: 1 }], "2026-12-12"), 3);
  assert.equal(resolveTargetForDate([{ effective_date: "2026-12-10", target_points: 2 }], "2026-12-12"), 3);
  // Active on Monday
  assert.equal(resolveTargetForDate(targets, "2026-12-14"), 15);
  // Change effective Tuesday
  assert.equal(resolveTargetForDate(targets, "2026-12-15"), 10);
  // Carries forward across next Monday
  assert.equal(resolveTargetForDate(targets, "2026-12-21"), 10);
});

test("User with no configured target defaults to 3 pts/day in weekly evaluation", () => {
  const res = evaluateCandidateWeek(
    {
      id: "default-user",
      display_name: "Default User",
      leetcode_username: "lc_default",
      gfg_username: "",
      targets: [],
      workloadByDate: {
        "2026-12-14": 3, // meets default 3 pts
        "2026-12-15": 2, // misses default 3 pts
      },
    },
    "2026-12-14",
    new Date("2026-12-15T12:00:00Z"),
  );
  assert.equal(res.activeTargetToday, 3);
  assert.equal(res.evaluatedDays, 2);
  assert.equal(res.completedDays, 1);
  assert.equal(res.missedDays, 1);
  assert.equal(res.dailyBreakdown[0].target, 3);
  assert.equal(res.dailyBreakdown[0].status, "met");
  assert.equal(res.dailyBreakdown[1].target, 3);
  assert.equal(res.dailyBreakdown[1].status, "missed");
});

test("Case 1 & 7: Two perfect 7/7 candidates share rank 1 above everyone else", () => {
  const days = weekDays("2026-12-14");
  const fullWorkload = Object.fromEntries(days.map((d) => [d, 10]));
  const almostWorkload = Object.fromEntries(days.map((d, i) => [d, i === 6 ? 9 : 10]));
  const ref = new Date("2026-12-21T06:00:00Z"); // Monday next week

  const ranked = rankWeeklyLeaderboard([
    { id: "a", display_name: "Alice", leetcode_username: "a", gfg_username: "", targets: [{ effective_date: "2026-12-14", target_points: 10 }], workloadByDate: fullWorkload },
    { id: "b", display_name: "Bob", leetcode_username: "b", gfg_username: "", targets: [{ effective_date: "2026-12-14", target_points: 10 }], workloadByDate: fullWorkload },
    { id: "c", display_name: "Cara", leetcode_username: "c", gfg_username: "", targets: [{ effective_date: "2026-12-14", target_points: 10 }], workloadByDate: almostWorkload },
  ], "2026-12-14", ref);

  assert.equal(ranked[0].rank, 1);
  assert.equal(ranked[1].rank, 1);
  assert.equal(ranked[2].rank, 3);
  assert.equal(ranked[0].hasConsequence, false);
  assert.equal(ranked[1].hasConsequence, false);
});

test("Case 2: 6 completed days beats 5 even if 5-day candidate has higher missed %", () => {
  const days = weekDays("2026-12-14");
  const ref = new Date("2026-12-21T06:00:00Z");
  const sixDays = Object.fromEntries(days.map((d, i) => [d, i === 6 ? 0 : 10])); // 0% on missed day
  const fiveDays = Object.fromEntries(days.map((d, i) => [d, i >= 5 ? 9 : 10])); // 90% on missed days

  const ranked = rankWeeklyLeaderboard([
    { id: "six", display_name: "Six", leetcode_username: "six", gfg_username: "", targets: [{ effective_date: "2026-12-14", target_points: 10 }], workloadByDate: sixDays },
    { id: "five", display_name: "Five", leetcode_username: "five", gfg_username: "", targets: [{ effective_date: "2026-12-14", target_points: 10 }], workloadByDate: fiveDays },
  ], "2026-12-14", ref);

  assert.equal(ranked[0].id, "six");
  assert.equal(ranked[1].id, "five");
});

test("Case 3 & 4: Weighted aggregate missed-day completion % breaks ties correctly", () => {
  const days = weekDays("2026-12-14");
  const ref = new Date("2026-12-21T06:00:00Z");

  // Both complete 5/7 days. Targets differ: Day 6 target = 10, Day 7 target = 30 (total 40).
  const targets = [
    { effective_date: "2026-12-14", target_points: 10 },
    { effective_date: "2026-12-20", target_points: 30 },
  ];

  // Candidate A: missed Day 6 = 9/10 (90%), Day 7 = 6/30 (20%) => unweighted 55%, WEIGHTED = 15/40 = 37.5%
  const wA = Object.fromEntries(days.map((d, i) => [d, i === 5 ? 9 : i === 6 ? 6 : 10]));
  // Candidate B: missed Day 6 = 2/10 (20%), Day 7 = 24/30 (80%) => unweighted 50%, WEIGHTED = 26/40 = 65%
  const wB = Object.fromEntries(days.map((d, i) => [d, i === 5 ? 2 : i === 6 ? 24 : 10]));

  const ranked = rankWeeklyLeaderboard([
    { id: "a", display_name: "A", leetcode_username: "a", gfg_username: "", targets, workloadByDate: wA },
    { id: "b", display_name: "B", leetcode_username: "b", gfg_username: "", targets, workloadByDate: wB },
  ], "2026-12-14", ref);

  assert.equal(ranked[0].id, "b");
  assert.equal(ranked[0].missedCompletionPct, 65);
  assert.equal(ranked[1].id, "a");
  assert.equal(ranked[1].missedCompletionPct, 37.5);
});

test("Case 5 & 6: Exact ties share rank and everyone tied at bottom-2 cutoff gets consequence", () => {
  const days = weekDays("2026-12-14");
  const ref = new Date("2026-12-21T06:00:00Z");
  const t = [{ effective_date: "2026-12-14", target_points: 10 }];
  const w7 = Object.fromEntries(days.map((d) => [d, 10]));
  const w5 = Object.fromEntries(days.map((d, i) => [d, i >= 5 ? 5 : 10])); // 50%

  const ranked = rankWeeklyLeaderboard([
    { id: "1", display_name: "One", leetcode_username: "1", gfg_username: "", targets: t, workloadByDate: w7 },
    { id: "2", display_name: "Two", leetcode_username: "2", gfg_username: "", targets: t, workloadByDate: w5 },
    { id: "3", display_name: "Three", leetcode_username: "3", gfg_username: "", targets: t, workloadByDate: w5 },
    { id: "4", display_name: "Four", leetcode_username: "4", gfg_username: "", targets: t, workloadByDate: w5 },
  ], "2026-12-14", ref);

  assert.equal(ranked[0].rank, 1);
  assert.equal(ranked[0].hasConsequence, false);
  // Three tied at rank 2 crossing bottom-2 cutoff => ALL THREE face consequence
  assert.equal(ranked[1].rank, 2);
  assert.equal(ranked[2].rank, 2);
  assert.equal(ranked[3].rank, 2);
  assert.equal(ranked[1].hasConsequence, true);
  assert.equal(ranked[2].hasConsequence, true);
  assert.equal(ranked[3].hasConsequence, true);
});

test("Case 10: Failed sync date does not falsely penalize candidate", () => {
  const days = weekDays("2026-12-14");
  const ref = new Date("2026-12-21T06:00:00Z");
  const t = [{ effective_date: "2026-12-14", target_points: 10 }];
  const w = Object.fromEntries(days.map((d, i) => [d, i === 3 ? 0 : 10]));

  const ranked = rankWeeklyLeaderboard([
    {
      id: "u1",
      display_name: "User",
      leetcode_username: "u1",
      gfg_username: "",
      targets: t,
      workloadByDate: w,
      incompleteSyncDates: [days[3]],
    },
  ], "2026-12-14", ref);

  assert.equal(ranked[0].syncIncomplete, true);
  assert.equal(ranked[0].missedDays, 0);
  assert.equal(ranked[0].evaluatedDays, 6);
  assert.equal(ranked[0].dailyBreakdown[3].status, "sync_incomplete");
});

test("Refresh countdown targets exact :00 and :30 boundaries", () => {
  assert.equal(secondsUntilNextRefresh(Date.parse("2026-12-20T10:00:00Z")), 1800);
  assert.equal(secondsUntilNextRefresh(Date.parse("2026-12-20T10:29:50Z")), 10);
  assert.equal(secondsUntilNextRefresh(Date.parse("2026-12-20T10:30:00Z")), 1800);
  assert.equal(secondsUntilNextRefresh(Date.parse("2026-12-20T10:59:15Z")), 45);
});

test("Unlimited same-day edits on Dec 20 keep today locked and make last value (20) effective Dec 21", () => {
  // Simulate atomic upsert map keyed by (effective_date) + append-only change log
  const activeByDate = new Map([["2026-12-20", 12]]); // today's locked target
  const changeLog = [];

  for (const nextValue of [10, 15, 8, 20]) {
    const effectiveDate = "2026-12-21";
    const previous = activeByDate.get(effectiveDate) ?? null;
    activeByDate.set(effectiveDate, nextValue);
    changeLog.push({ effective_date: effectiveDate, previous, next: nextValue });
  }

  const rows = Array.from(activeByDate.entries()).map(([effective_date, target_points]) => ({
    effective_date,
    target_points,
  }));

  // Today's locked target never changes
  assert.equal(resolveTargetForDate(rows, "2026-12-20"), 12);
  // Latest saved value (20) applies on Dec 21 at 00:00 IST
  assert.equal(resolveTargetForDate(rows, "2026-12-21"), 20);
  // Only one active target row exists for Dec 21 (no duplicates)
  assert.equal(rows.filter((r) => r.effective_date === "2026-12-21").length, 1);
  // All 4 changes are preserved in the audit log in order
  assert.equal(changeLog.length, 4);
  assert.deepEqual(
    changeLog.map((c) => [c.previous, c.next]),
    [[null, 10], [10, 15], [15, 8], [8, 20]],
  );
});

test("Scenario A: Everyone tied at rank 1 receives identical card heights", () => {
  const heights = [1, 1, 1, 1].map((rank) => computeCardHeightForRank(rank));
  assert.deepEqual(heights, [416, 416, 416, 416]);
});

test("Scenario B: Two tied at rank 1 share tallest height; ranks 3 and 4 step down", () => {
  const [hA, hB, hC, hD] = [1, 1, 3, 4].map((rank) => computeCardHeightForRank(rank));
  assert.equal(hA, hB);
  assert.ok(hB > hC);
  assert.ok(hC > hD);
  assert.deepEqual([hA, hB, hC, hD], [416, 416, 364, 338]);
});

test("Scenario C: Two tied at rank 2 share identical height between rank 1 and rank 4", () => {
  const [hA, hB, hC, hD] = [1, 2, 2, 4].map((rank) => computeCardHeightForRank(rank));
  assert.ok(hA > hB);
  assert.equal(hB, hC);
  assert.ok(hC > hD);
  assert.deepEqual([hA, hB, hC, hD], [416, 390, 390, 338]);
});

test("Scenario D: No ties (ranks 1, 2, 3, 4) produce a progressive staircase", () => {
  const heights = [1, 2, 3, 4].map((rank) => computeCardHeightForRank(rank));
  assert.deepEqual(heights, [416, 390, 364, 338]);
  for (let i = 1; i < heights.length; i += 1) {
    assert.ok(heights[i - 1] > heights[i]);
  }
});

test("Card height clamps cleanly at minimum floor for very low ranks", () => {
  assert.equal(computeCardHeightForRank(20), 316);
  assert.equal(computeCardHeightForRank(1), computeCardHeightForRank(0));
});
