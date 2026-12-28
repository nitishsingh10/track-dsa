import assert from "node:assert/strict";
import test from "node:test";

import {
  classifyTopic,
  computeSemesterProgress,
  computeTopicCardStats,
  DEFAULT_SEMESTER_FILTER,
  DEFAULT_TOPIC_SORT,
  filterAndSortTopicGroups,
  parseTopicFiltersFromParams,
  parseTopicFiltersFromStorage,
  SEMESTER_BOUNDARY_TOPIC,
  TOPIC_CATALOG,
  writeTopicFiltersToParams,
} from "../src/lib/topic-catalog.ts";

test("Defaults match spec: Semester=All, Sort Order=Oldest", () => {
  assert.equal(DEFAULT_SEMESTER_FILTER, "All");
  assert.equal(DEFAULT_TOPIC_SORT, "oldest");
  assert.equal(SEMESTER_BOUNDARY_TOPIC, "Stacks");
});

test("Semester 2 ends with Linked List and Semester 3 begins with Stacks and ends with Graphs", () => {
  const sem2 = TOPIC_CATALOG.filter((e) => e.semester === 2).sort((a, b) => a.teachingOrder - b.teachingOrder);
  const sem3 = TOPIC_CATALOG.filter((e) => e.semester === 3).sort((a, b) => a.teachingOrder - b.teachingOrder);

  assert.equal(sem2.length, 18);
  assert.equal(sem2[0].topic, "Introduction / Algorithms / Time Complexity");
  assert.equal(sem2[sem2.length - 1].topic, "Linked List");

  assert.equal(sem3.length, 11);
  assert.equal(sem3[0].topic, "Stacks");
  assert.equal(sem3[sem3.length - 1].topic, "Graphs");

  // Teaching order is strictly monotonic across both semesters
  for (let i = 1; i < TOPIC_CATALOG.length; i += 1) {
    assert.ok(TOPIC_CATALOG[i - 1].teachingOrder < TOPIC_CATALOG[i].teachingOrder);
  }
});

test("Safe alias normalization maps known variants without broad substring guesses", () => {
  assert.equal(classifyTopic("2D Matrix")?.topic, "2D Matrices");
  assert.equal(classifyTopic("2 Pointers")?.topic, "Two Pointers");
  assert.equal(classifyTopic("Linked Lists")?.topic, "Linked List");
  assert.equal(classifyTopic("BST")?.topic, "Binary Search Trees (BST)");
  assert.equal(classifyTopic("Double Ended Queue")?.topic, "Deque");
  assert.equal(classifyTopic("Maths")?.topic, "Mathematics / Prime Numbers");
  assert.equal(classifyTopic("Stack")?.semester, 3);
  assert.equal(classifyTopic("Binary Search")?.semester, 2);

  // Unknown topics MUST NOT match via broad substring
  assert.equal(classifyTopic("System Design Trees"), null);
  assert.equal(classifyTopic("Graphql Basics"), null);
  assert.equal(classifyTopic("Custom Unmapped Topic"), null);
});

test("No duplicate canonical topics when aliases appear together", () => {
  const result = filterAndSortTopicGroups(
    [{ topic: "Linked List" }, { topic: "Linked Lists" }, { topic: "Stack" }, { topic: "Stacks" }],
    "All",
    "oldest",
  );
  assert.deepEqual(
    result.classified.map((g) => g.canonicalTopic),
    ["Linked List", "Stacks"],
  );
});

test("Oldest and Latest sorting within Semester 2 and Semester 3", () => {
  const sample = [
    { topic: "Graphs" },
    { topic: "Arrays" },
    { topic: "Stacks" },
    { topic: "Linked List" },
    { topic: "Trees" },
    { topic: "Hashing" },
  ];

  assert.deepEqual(
    filterAndSortTopicGroups(sample, 2, "oldest").classified.map((g) => g.topic),
    ["Arrays", "Hashing", "Linked List"],
  );
  assert.deepEqual(
    filterAndSortTopicGroups(sample, 2, "latest").classified.map((g) => g.topic),
    ["Linked List", "Hashing", "Arrays"],
  );
  assert.deepEqual(
    filterAndSortTopicGroups(sample, 3, "oldest").classified.map((g) => g.topic),
    ["Stacks", "Trees", "Graphs"],
  );
  assert.deepEqual(
    filterAndSortTopicGroups(sample, 3, "latest").classified.map((g) => g.topic),
    ["Graphs", "Trees", "Stacks"],
  );
});

test("Combined Semester = All ordering (Oldest: Sem 2 -> Sem 3; Latest: Sem 3 rev -> Sem 2 rev)", () => {
  const sample = [
    { topic: "Arrays" },
    { topic: "Linked List" },
    { topic: "Stacks" },
    { topic: "Graphs" },
    { topic: "Unclassified Extra" },
  ];

  const allOldest = filterAndSortTopicGroups(sample, "All", "oldest");
  assert.deepEqual(
    allOldest.classified.map((g) => g.topic),
    ["Arrays", "Linked List", "Stacks", "Graphs"],
  );
  assert.deepEqual(allOldest.unassigned.map((g) => g.topic), ["Unclassified Extra"]);

  const allLatest = filterAndSortTopicGroups(sample, "All", "latest");
  assert.deepEqual(
    allLatest.classified.map((g) => g.topic),
    ["Graphs", "Stacks", "Linked List", "Arrays"],
  );
  assert.deepEqual(allLatest.unassigned.map((g) => g.topic), ["Unclassified Extra"]);

  // Unassigned topics excluded when Semester 2 or Semester 3 is explicitly selected
  assert.deepEqual(filterAndSortTopicGroups(sample, 2, "latest").unassigned, []);
  assert.deepEqual(filterAndSortTopicGroups(sample, 3, "latest").unassigned, []);
});

test("Progress counts distinct questions accurately for All, Semester 2, and Semester 3", () => {
  const questions = [
    { problem_key: "lc:two-sum", topic: "Arrays", solved: true },
    { problem_key: "lc:two-sum", topic: "Arrays", solved: true }, // duplicate ignored
    { problem_key: "gfg:reverse-ll", topic: "Linked Lists", solved: false },
    { problem_key: "lc:valid-parens", topic: "Stack", solved: true },
    { problem_key: "lc:level-order", topic: "Trees", solved: false },
    { problem_key: "gfg:bfs", topic: "Graphs", solved: true },
    { problem_key: "lc:misc", topic: "Mystery Topic", solved: true },
  ];

  assert.deepEqual(computeSemesterProgress(questions, 2), {
    semester: 2,
    topicCount: 2,
    totalQuestions: 2,
    solvedQuestions: 1,
    completionPct: 50,
  });
  assert.deepEqual(computeSemesterProgress(questions, 3), {
    semester: 3,
    topicCount: 3,
    totalQuestions: 3,
    solvedQuestions: 2,
    completionPct: 67,
  });
  assert.deepEqual(computeSemesterProgress(questions, "All"), {
    semester: "All",
    topicCount: 6,
    totalQuestions: 6,
    solvedQuestions: 4,
    completionPct: 67,
  });
});

test("Topic card stats: zero solved, partial (Trees 17/59), fully solved, and zero-question safe", () => {
  // Zero solved
  const zeroSolved = computeTopicCardStats([
    { problem_key: "lc:1", solved: false },
    { problem_key: "lc:2", solved: false },
  ]);
  assert.deepEqual(zeroSolved, {
    total: 2,
    solved: 0,
    remaining: 2,
    completionPct: 0,
    isCompleted: false,
    statusLabel: "0 solved · 2 remaining · 0% complete",
  });

  // Example from spec: Trees 17 / 59 -> 42 remaining -> 29% complete
  const trees = Array.from({ length: 59 }, (_, i) => ({
    problem_key: `lc:tree-${i}`,
    solved: i < 17,
  }));
  const treeStats = computeTopicCardStats(trees);
  assert.deepEqual(treeStats, {
    total: 59,
    solved: 17,
    remaining: 42,
    completionPct: 29,
    isCompleted: false,
    statusLabel: "17 solved · 42 remaining · 29% complete",
  });
  assert.equal(treeStats.solved + treeStats.remaining, treeStats.total);

  // Fully solved -> 100% and isCompleted: true
  const full = computeTopicCardStats([
    { problem_key: "lc:a", solved: true },
    { problem_key: "gfg:b", solved: true },
  ]);
  assert.deepEqual(full, {
    total: 2,
    solved: 2,
    remaining: 0,
    completionPct: 100,
    isCompleted: true,
    statusLabel: "2 solved · 0 remaining · 100% complete",
  });

  // Zero questions -> safe empty state, NEVER 100% or completed
  const empty = computeTopicCardStats([]);
  assert.deepEqual(empty, {
    total: 0,
    solved: 0,
    remaining: 0,
    completionPct: 0,
    isCompleted: false,
    statusLabel: "0 solved · 0 remaining · 0% complete",
  });
});

test("Topic card stats: near-complete rounding (199/200 -> 100%) is NOT marked completed", () => {
  const nearlyDone = Array.from({ length: 200 }, (_, i) => ({
    problem_key: `lc:q-${i}`,
    solved: i < 199,
  }));
  const stats = computeTopicCardStats(nearlyDone);
  assert.equal(stats.solved, 199);
  assert.equal(stats.remaining, 1);
  assert.equal(stats.completionPct, 100);
  assert.equal(stats.isCompleted, false);
  assert.equal(stats.statusLabel, "199 solved · 1 remaining · 100% complete");
});

test("Topic card stats deduplicates repeated problem_key records", () => {
  const duped = [
    { problem_key: "lc:same", solved: true },
    { problem_key: "lc:same", solved: true },
    { problem_key: "gfg:other", solved: false },
  ];
  const stats = computeTopicCardStats(duped);
  assert.equal(stats.total, 2);
  assert.equal(stats.solved, 1);
  assert.equal(stats.remaining, 1);
  assert.equal(stats.completionPct, 50);
  assert.equal(stats.isCompleted, false);
});

test("All 5 Topics filters round-trip cleanly through URL query parameters and ignore invalid values", () => {
  const params = writeTopicFiltersToParams(new URLSearchParams("view=topics"), {
    semester: 3,
    sort: "latest",
    platform: "LeetCode",
    difficulty: "Medium",
    search: "Trees",
  });
  assert.equal(params.get("view"), "topics");
  assert.equal(params.get("semester"), "3");
  assert.equal(params.get("sort"), "latest");
  assert.equal(params.get("platform"), "leetcode");
  assert.equal(params.get("difficulty"), "medium");
  assert.equal(params.get("search"), "Trees");

  const parsed = parseTopicFiltersFromParams(params);
  assert.equal(parsed.hasAnyParam, true);
  assert.deepEqual(parsed.filters, {
    semester: 3,
    sort: "latest",
    platform: "LeetCode",
    difficulty: "Medium",
    search: "Trees",
  });

  // Invalid values gracefully fall back to defaults
  const invalid = parseTopicFiltersFromParams(
    new URLSearchParams("semester=99&sort=random&platform=hackerrank&difficulty=insane"),
  );
  assert.deepEqual(invalid.filters, {
    semester: "All",
    sort: "oldest",
    platform: "All",
    difficulty: "All",
    search: "",
  });

  // Empty search is omitted from URL
  const emptySearch = writeTopicFiltersToParams(new URLSearchParams("search=old"), {
    semester: "All",
    sort: "oldest",
    platform: "All",
    difficulty: "All",
    search: "   ",
  });
  assert.equal(emptySearch.has("search"), false);
});

test("localStorage parser restores valid state and rejects corrupted JSON safely", () => {
  const raw = JSON.stringify({
    semester: 2,
    sort: "latest",
    platform: "GeeksforGeeks",
    difficulty: "Hard",
    search: "Graphs",
  });
  assert.deepEqual(parseTopicFiltersFromStorage(raw), {
    semester: 2,
    sort: "latest",
    platform: "GeeksforGeeks",
    difficulty: "Hard",
    search: "Graphs",
  });
  assert.equal(parseTopicFiltersFromStorage("{not-json"), null);
  assert.equal(parseTopicFiltersFromStorage(null), null);
});
