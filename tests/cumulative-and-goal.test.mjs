import assert from "node:assert/strict";
import test from "node:test";

import { buildCumulativeSeries } from "../src/lib/cumulative-progress.ts";

function computeMonthlyGoalStats(solved, target) {
  const safeSolved = Math.max(0, solved);
  if (!target || target <= 0) {
    return { hasTarget: false, solved: safeSolved, target: null, pctRaw: 0, pctBar: 0, remaining: 0, achieved: false, exceededBy: 0 };
  }
  const pctRaw = Math.round((safeSolved / target) * 100);
  return {
    hasTarget: true,
    solved: safeSolved,
    target,
    pctRaw,
    pctBar: Math.min(100, pctRaw),
    remaining: Math.max(0, target - safeSolved),
    achieved: safeSolved >= target,
    exceededBy: Math.max(0, safeSolved - target),
  };
}

test("Cumulative series matches exact step-line example (flat zero days, proportional jumps, never decreases)", () => {
  // 172 prior questions solved before Mon Dec 21, 2026
  const prior = Array.from({ length: 172 }, (_, i) => ({
    problem_key: `lc:prior-${i}`,
    solved: true,
    solved_at: "2026-10-15T10:00:00Z",
  }));
  const week = [
    // Wed Dec 23: +2
    { problem_key: "lc:w1", solved: true, solved_at: "2026-12-23T08:00:00Z" },
    { problem_key: "gfg:w2", solved: true, solved_at: "2026-12-23T09:00:00Z" },
    // Fri Dec 25: +5
    { problem_key: "lc:f1", solved: true, solved_at: "2026-12-25T08:00:00Z" },
    { problem_key: "lc:f2", solved: true, solved_at: "2026-12-25T09:00:00Z" },
    { problem_key: "lc:f3", solved: true, solved_at: "2026-12-25T10:00:00Z" },
    { problem_key: "gfg:f4", solved: true, solved_at: "2026-12-25T11:00:00Z" },
    { problem_key: "gfg:f5", solved: true, solved_at: "2026-12-25T12:00:00Z" },
    // Sun Dec 27: +3
    { problem_key: "lc:s1", solved: true, solved_at: "2026-12-27T08:00:00Z" },
    { problem_key: "lc:s2", solved: true, solved_at: "2026-12-27T09:00:00Z" },
    { problem_key: "gfg:s3", solved: true, solved_at: "2026-12-27T10:00:00Z" },
  ];

  const res = buildCumulativeSeries([...prior, ...week], "30d", new Date("2026-12-27T12:00:00Z"));
  // Starts at actual lifetime total BEFORE the 30-day window (172, NOT 0!)
  assert.equal(res.startingTotal, 172);
  assert.equal(res.periodAdded, 10);
  assert.equal(res.lifetimeTotal, 182);

  const byDate = new Map(res.points.map((p) => [p.date, p]));
  assert.equal(byDate.get("2026-12-21").cumulative, 172);
  assert.equal(byDate.get("2026-12-22").cumulative, 172); // flat
  assert.equal(byDate.get("2026-12-23").cumulative, 174); // +2
  assert.equal(byDate.get("2026-12-24").cumulative, 174); // flat
  assert.equal(byDate.get("2026-12-25").cumulative, 179); // +5
  assert.equal(byDate.get("2026-12-26").cumulative, 179); // flat
  assert.equal(byDate.get("2026-12-27").cumulative, 182); // +3

  // Monotonically non-decreasing
  for (let i = 1; i < res.points.length; i += 1) {
    assert.ok(res.points[i].cumulative >= res.points[i - 1].cumulative);
  }
});

test("Duplicate sync / resubmissions keep earliest IST solve date and never inflate cumulative total", () => {
  const res = buildCumulativeSeries(
    [
      { problem_key: "lc:dup", solved: true, solved_at: "2026-12-25T10:00:00Z" }, // later resubmission
      { problem_key: "lc:dup", solved: true, solved_at: "2026-12-10T10:00:00Z" }, // earliest solve
      { problem_key: "lc:dup", solved: true, solved_at: "2026-12-28T10:00:00Z" }, // another resubmission
    ],
    "30d",
    new Date("2026-12-28T12:00:00Z"),
  );
  assert.equal(res.lifetimeTotal, 1);
  assert.equal(res.periodAdded, 1);
  const byDate = new Map(res.points.map((p) => [p.date, p]));
  assert.equal(byDate.get("2026-12-10").dailyNew, 1);
  assert.equal(byDate.get("2026-12-25").dailyNew, 0);
  assert.equal(byDate.get("2026-12-28").dailyNew, 0);
});

test("Undated solves counted in lifetimeTotal & undatedCount without fabricating dates", () => {
  const res = buildCumulativeSeries(
    [
      { problem_key: "lc:dated", solved: true, solved_at: "2026-12-20T10:00:00Z" },
      { problem_key: "gfg:undated", solved: true, solved_at: null },
    ],
    "all",
    new Date("2026-12-28T12:00:00Z"),
  );
  assert.equal(res.lifetimeTotal, 2);
  assert.equal(res.datedTotal, 1);
  assert.equal(res.undatedCount, 1);
});

test("90d window retains prior total and empty history produces clean zero state", () => {
  const empty = buildCumulativeSeries([], "30d", new Date("2026-12-28T12:00:00Z"));
  assert.equal(empty.lifetimeTotal, 0);
  assert.equal(empty.periodAdded, 0);
  assert.equal(empty.points.length, 30);

  const w90 = buildCumulativeSeries(
    [{ problem_key: "lc:old", solved: true, solved_at: "2025-01-01T10:00:00Z" }],
    "90d",
    new Date("2026-12-28T12:00:00Z"),
  );
  assert.equal(w90.startingTotal, 1);
  assert.equal(w90.points.length, 90);
  assert.equal(w90.points[0].cumulative, 1);
});

test("Monthly question goal: no target, partial (24/60), achieved (60/60), and exceeded (72/60)", () => {
  assert.deepEqual(computeMonthlyGoalStats(10, null), {
    hasTarget: false, solved: 10, target: null, pctRaw: 0, pctBar: 0, remaining: 0, achieved: false, exceededBy: 0,
  });
  assert.deepEqual(computeMonthlyGoalStats(24, 60), {
    hasTarget: true, solved: 24, target: 60, pctRaw: 40, pctBar: 40, remaining: 36, achieved: false, exceededBy: 0,
  });
  assert.deepEqual(computeMonthlyGoalStats(60, 60), {
    hasTarget: true, solved: 60, target: 60, pctRaw: 100, pctBar: 100, remaining: 0, achieved: true, exceededBy: 0,
  });
  assert.deepEqual(computeMonthlyGoalStats(72, 60), {
    hasTarget: true, solved: 72, target: 60, pctRaw: 120, pctBar: 100, remaining: 0, achieved: true, exceededBy: 12,
  });
});

test("Daily workload focus uses 1/2/3 weighted points separately from question counts", () => {
  const weights = { Easy: 1, Medium: 2, Hard: 3 };
  const todaysSolves = [
    { problem_key: "lc:1", difficulty: "Medium", solved: true },
    { problem_key: "gfg:2", difficulty: "Easy", solved: true },
    { problem_key: "lc:1", difficulty: "Medium", solved: true }, // duplicate sync must not double-count
  ];
  const unique = new Map();
  for (const q of todaysSolves) {
    if (q.solved && !unique.has(q.problem_key)) unique.set(q.problem_key, q);
  }
  const questionCount = unique.size;
  const workloadPts = [...unique.values()].reduce((sum, q) => sum + weights[q.difficulty], 0);
  const targetPts = 3;

  assert.equal(questionCount, 2); // question count stays 2
  assert.equal(workloadPts, 3); // weighted points = 2 (Medium) + 1 (Easy) = 3
  assert.equal(Math.min(100, Math.round((workloadPts / targetPts) * 100)), 100);
  assert.equal(Math.max(0, targetPts - workloadPts), 0);
});

test("Cumulative IST month boundary assigns late-UTC Nov 30 solve to Dec in Asia/Kolkata", () => {
  const res = buildCumulativeSeries(
    [{ problem_key: "lc:ist-boundary", solved: true, solved_at: "2026-11-30T19:30:00Z" }], // 2026-12-01 01:00 IST
    "30d",
    new Date("2026-12-05T12:00:00Z"),
  );
  const byDate = new Map(res.points.map((p) => [p.date, p]));
  assert.equal(byDate.get("2026-11-30").dailyNew, 0);
  assert.equal(byDate.get("2026-12-01").dailyNew, 1);
  assert.equal(byDate.get("2026-12-01").cumulative, 1);
});
