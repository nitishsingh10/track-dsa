import assert from "node:assert/strict";
import test from "node:test";

import {
  evaluateCandidateWeek,
  rankWeeklyLeaderboard,
  resolveTargetForDate,
} from "../src/lib/accountability.ts";
import {
  normalizeDateKey,
  normalizeDifficulty,
  pointsForDifficulty,
} from "../src/lib/scoring.ts";

test("Case-insensitive difficulty normalization never guesses unknown values", () => {
  assert.equal(normalizeDifficulty("Easy"), "Easy");
  assert.equal(normalizeDifficulty(" easy "), "Easy");
  assert.equal(normalizeDifficulty("MEDIUM"), "Medium");
  assert.equal(normalizeDifficulty("hard"), "Hard");
  assert.equal(normalizeDifficulty("unknown"), null);
  assert.equal(normalizeDifficulty(null), null);

  assert.equal(pointsForDifficulty("easy"), 1);
  assert.equal(pointsForDifficulty("MEDIUM"), 3);
  assert.equal(pointsForDifficulty("Hard"), 5);
  assert.equal(pointsForDifficulty(undefined), 0);
});

test("normalizeDateKey safely handles strings, ISO timestamps, and JS Date objects without throwing", () => {
  assert.equal(normalizeDateKey("2026-12-28"), "2026-12-28");
  assert.equal(normalizeDateKey("2026-12-28T00:00:00.000Z"), "2026-12-28");
  assert.equal(normalizeDateKey(new Date("2026-12-27T18:30:00.000Z")), "2026-12-28"); // 00:00 IST
  assert.equal(normalizeDateKey(null), null);
  assert.equal(normalizeDateKey("invalid"), null);
});

test("Basic workload completion and combined difficulty weights", () => {
  assert.equal(pointsForDifficulty("Easy") * 2 + pointsForDifficulty("Hard"), 7);
  assert.equal(pointsForDifficulty("Easy") + pointsForDifficulty("Medium"), 4);

  const res = evaluateCandidateWeek(
    {
      id: "u1",
      display_name: "Test",
      leetcode_username: "lc",
      gfg_username: "gfg",
      targets: [{ effective_date: "2026-12-21", target_points: 5 }],
      workloadByDate: {
        "2026-12-21": 5, // target 5, workload 5 -> met
        "2026-12-22": 7, // target 5, workload 7 -> met
        "2026-12-23": 4, // target 5, workload 4 -> missed
      },
    },
    "2026-12-21",
    new Date("2026-12-23T12:00:00Z"),
  );
  assert.equal(res.completedDays, 2);
  assert.equal(res.evaluatedDays, 3);
  assert.equal(res.weeklyPoints, 2);
  assert.equal(res.dailyBreakdown[0].status, "met");
  assert.equal(res.dailyBreakdown[1].status, "met");
  assert.equal(res.dailyBreakdown[2].status, "missed");
});

test("Failed sync on a day does NOT erase a day where user already met target", () => {
  const res = evaluateCandidateWeek(
    {
      id: "u1",
      display_name: "Test",
      leetcode_username: "lc",
      gfg_username: "gfg",
      targets: [{ effective_date: "2026-12-21", target_points: 5 }],
      workloadByDate: {
        "2026-12-21": 5, // ALREADY met target!
        "2026-12-22": 2, // below target while sync failed -> sync_incomplete (not penalized)
      },
      incompleteSyncDates: ["2026-12-21", "2026-12-22"],
    },
    "2026-12-21",
    new Date("2026-12-22T12:00:00Z"),
  );
  assert.equal(res.completedDays, 1);
  assert.equal(res.weeklyPoints, 1);
  assert.equal(res.missedDays, 0);
  assert.equal(res.dailyBreakdown[0].status, "met");
  assert.equal(res.dailyBreakdown[1].status, "sync_incomplete");
});

test("E2E Regression: Mon-Fri exact table produces 4/7 completed target days", () => {
  // Week: Mon 2026-12-21 .. Sun 2026-12-27
  const targets = [
    { effective_date: "2026-12-21", target_points: 5 }, // Mon-Wed: 5 (carried forward)
    { effective_date: "2026-12-24", target_points: 3 }, // Thu: 3
    { effective_date: "2026-12-25", target_points: 5 }, // Fri-Sun: 5
  ];

  // Confirm effective targets per day (including carry-forward)
  assert.equal(resolveTargetForDate(targets, "2026-12-21"), 5);
  assert.equal(resolveTargetForDate(targets, "2026-12-22"), 5);
  assert.equal(resolveTargetForDate(targets, "2026-12-23"), 5);
  assert.equal(resolveTargetForDate(targets, "2026-12-24"), 3);
  assert.equal(resolveTargetForDate(targets, "2026-12-25"), 5);

  const ranked = rankWeeklyLeaderboard(
    [
      {
        id: "student",
        display_name: "Student",
        leetcode_username: "student_lc",
        gfg_username: "student_gfg",
        targets,
        workloadByDate: {
          "2026-12-21": 5, // Mon: 1 Hard (5) vs 5 -> Completed
          "2026-12-22": 6, // Tue: 2 Medium (6) vs 5 -> Completed
          "2026-12-23": 2, // Wed: 2 Easy (2) vs 5 -> Incomplete
          "2026-12-24": 3, // Thu: 1 Medium (3) vs 3 -> Completed
          "2026-12-25": 6, // Fri: 1 Hard + 1 Easy (6) vs 5 -> Completed
        },
        difficultyByDate: {
          "2026-12-21": { easy: 0, medium: 0, hard: 1, missingDifficulty: 0 },
          "2026-12-22": { easy: 0, medium: 2, hard: 0, missingDifficulty: 0 },
          "2026-12-23": { easy: 2, medium: 0, hard: 0, missingDifficulty: 0 },
          "2026-12-24": { easy: 0, medium: 1, hard: 0, missingDifficulty: 0 },
          "2026-12-25": { easy: 1, medium: 0, hard: 1, missingDifficulty: 0 },
        },
      },
    ],
    "2026-12-21",
    new Date("2026-12-27T18:00:00Z"), // Sunday night IST
  );

  const student = ranked[0];
  assert.equal(student.completedDays, 4);
  assert.equal(student.weeklyPoints, 4);
  assert.equal(student.evaluatedDays, 7);
  assert.equal(student.missedDays, 3); // Wed (2/5), Sat (0/5), Sun (0/5)
  assert.equal(student.dailyBreakdown[0].status, "met");
  assert.equal(student.dailyBreakdown[1].status, "met");
  assert.equal(student.dailyBreakdown[2].status, "missed");
  assert.equal(student.dailyBreakdown[3].status, "met");
  assert.equal(student.dailyBreakdown[4].status, "met");
  assert.equal(student.dailyBreakdown[0].hardCount, 1);
  assert.equal(student.dailyBreakdown[4].easyCount, 1);
  assert.equal(student.dailyBreakdown[4].hardCount, 1);
});
