import assert from "node:assert/strict";
import test from "node:test";

import {
  buildMonthlyGarden,
  countUniqueSolvesByDateIST,
  daysInCalendarMonth,
  intensityLevel,
} from "../src/lib/monthly-garden.ts";

test("Correct day counts including leap year Feb 2024 vs non-leap Feb 2026 vs Dec 2026", () => {
  assert.equal(daysInCalendarMonth(2024, 1), 29); // leap year Feb
  assert.equal(daysInCalendarMonth(2026, 1), 28); // non-leap Feb
  assert.equal(daysInCalendarMonth(2026, 11), 31); // Dec
  assert.equal(daysInCalendarMonth(2026, 3), 30); // Apr
});

test("Weekday alignment uses Monday=0..Sunday=6", () => {
  // Dec 1, 2026 is a Tuesday -> leadingEmptyCells = 1 (Mon empty)
  const dec = buildMonthlyGarden([], new Date("2026-12-15T12:00:00Z"));
  assert.equal(dec.year, 2026);
  assert.equal(dec.monthIndex, 11);
  assert.equal(dec.daysInMonth, 31);
  assert.equal(dec.leadingEmptyCells, 1);
  assert.equal(dec.days[14].isToday, true);
  assert.equal(dec.days[15].isFuture, true);

  // Feb 1, 2024 (leap year) is Thursday -> leadingEmptyCells = 3 (Mon, Tue, Wed)
  const febLeap = buildMonthlyGarden([], new Date("2024-02-29T12:00:00Z"));
  assert.equal(febLeap.daysInMonth, 29);
  assert.equal(febLeap.leadingEmptyCells, 3);
  assert.equal(febLeap.days[28].date, "2024-02-29");
  assert.equal(febLeap.days[28].isToday, true);
});

test("Zero days, multiple solves/day, intensity levels, and deduplication", () => {
  const ref = new Date("2026-12-20T12:00:00Z");
  const questions = [
    // Duplicate sync record must NOT inflate count
    { problem_key: "lc:1", solved: true, solved_at: "2026-12-05T10:00:00Z" },
    { problem_key: "lc:1", solved: true, solved_at: "2026-12-05T10:00:00Z" },
    // 5 unique solves on Dec 10 -> intensity level 4
    { problem_key: "lc:2", solved: true, solved_at: "2026-12-10T06:00:00Z" },
    { problem_key: "lc:3", solved: true, solved_at: "2026-12-10T07:00:00Z" },
    { problem_key: "gfg:4", solved: true, solved_at: "2026-12-10T08:00:00Z" },
    { problem_key: "lc:5", solved: true, solved_at: "2026-12-10T09:00:00Z" },
    { problem_key: "gfg:6", solved: true, solved_at: "2026-12-10T10:00:00Z" },
    // Unsolved question ignored
    { problem_key: "lc:7", solved: false, solved_at: "2026-12-11T10:00:00Z" },
  ];

  const garden = buildMonthlyGarden(questions, ref);
  assert.equal(garden.totalSolvedInMonth, 6);
  assert.equal(garden.activeDaysInMonth, 2);
  assert.equal(garden.days[4].count, 1); // Dec 5
  assert.equal(garden.days[4].level, 1);
  assert.equal(garden.days[9].count, 5); // Dec 10
  assert.equal(garden.days[9].level, 4);
  assert.equal(garden.days[10].count, 0); // Dec 11 unsolved
  assert.equal(garden.days[10].level, 0);
  assert.equal(intensityLevel(0), 0);
  assert.equal(intensityLevel(1), 1);
  assert.equal(intensityLevel(2), 2);
  assert.equal(intensityLevel(3), 3);
  assert.equal(intensityLevel(5), 4);
});

test("User isolation ignores solves belonging to another user", () => {
  const counts = countUniqueSolvesByDateIST(
    [
      { problem_key: "lc:1", solved: true, solved_at: "2026-12-05T10:00:00Z", user_id: "u1" },
      { problem_key: "lc:2", solved: true, solved_at: "2026-12-05T11:00:00Z", user_id: "u2" },
    ],
    "u1",
  );
  assert.equal(counts.get("2026-12-05"), 1);
});

test("IST month/year boundary assigns 2026-11-30T18:30:00Z to Dec 1, 2026 and 2026-12-31T18:30:00Z to Jan 1, 2027", () => {
  const questions = [
    { problem_key: "lc:dec1", solved: true, solved_at: "2026-11-30T18:30:00Z" },
    { problem_key: "lc:jan1", solved: true, solved_at: "2026-12-31T18:30:00Z" },
  ];
  const dec = buildMonthlyGarden(questions, new Date("2026-12-01T00:00:00Z"));
  assert.equal(dec.days[0].date, "2026-12-01");
  assert.equal(dec.days[0].count, 1);
  assert.equal(dec.totalSolvedInMonth, 1); // Jan 1 solve NOT in Dec!

  const jan = buildMonthlyGarden(questions, new Date("2027-01-01T00:00:00Z"));
  assert.equal(jan.year, 2027);
  assert.equal(jan.monthIndex, 0);
  assert.equal(jan.days[0].date, "2027-01-01");
  assert.equal(jan.days[0].count, 1);
});
