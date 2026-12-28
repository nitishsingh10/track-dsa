import assert from "node:assert/strict";
import test from "node:test";

import {
  classifyTopic,
  computeSemesterProgress,
  DEFAULT_SEMESTER,
  DEFAULT_TOPIC_SORT,
  deriveSemesterCatalogFromOrderedTopics,
  filterAndSortTopicGroups,
  SEMESTER_BOUNDARY_TOPIC,
} from "../src/lib/topic-catalog.ts";

// Sample authoritative teaching sequence used strictly inside unit tests
const SAMPLE_SEQUENCE = [
  "Arrays",
  "Strings",
  "Recursion",
  "Linked Lists",
  "Stacks",
  "Queues",
  "Trees",
  "Graphs",
];

const SAMPLE_CATALOG = deriveSemesterCatalogFromOrderedTopics(SAMPLE_SEQUENCE);

test("Defaults are Semester 3 and Latest taught", () => {
  assert.equal(DEFAULT_SEMESTER, 3);
  assert.equal(DEFAULT_TOPIC_SORT, "latest");
  assert.equal(SEMESTER_BOUNDARY_TOPIC, "Stacks");
});

test("Case 1: Semester 2 contains every topic strictly before Stacks", () => {
  const sem2 = SAMPLE_CATALOG.filter((e) => e.semester === 2).map((e) => e.topic);
  assert.deepEqual(sem2, ["Arrays", "Strings", "Recursion", "Linked Lists"]);
});

test("Case 2 & 3: Stacks and all subsequent topics belong to Semester 3, never Semester 2", () => {
  const sem3 = SAMPLE_CATALOG.filter((e) => e.semester === 3).map((e) => e.topic);
  assert.deepEqual(sem3, ["Stacks", "Queues", "Trees", "Graphs"]);
  assert.equal(classifyTopic("Stacks", SAMPLE_CATALOG)?.semester, 3);
  assert.equal(classifyTopic("stacks", SAMPLE_CATALOG)?.semester, 3);
});

test("Case 4: No duplicate topics across semesters when sequence contains repeats", () => {
  const catalog = deriveSemesterCatalogFromOrderedTopics([
    "Arrays",
    "Arrays",
    "Stacks",
    "Stacks",
    "Trees",
    "Arrays",
  ]);
  assert.equal(catalog.length, 3);
  assert.deepEqual(
    catalog.map((c) => [c.topic, c.semester, c.teachingOrder]),
    [
      ["Arrays", 2, 1],
      ["Stacks", 3, 2],
      ["Trees", 3, 3],
    ],
  );
});

test("Missing boundary topic throws instead of guessing", () => {
  assert.throws(
    () => deriveSemesterCatalogFromOrderedTopics(["Arrays", "Strings"]),
    /Stacks/,
  );
});

test("Case 5 & 6: Latest taught (desc) and Oldest taught (asc) ordering within semester", () => {
  const groups = SAMPLE_SEQUENCE.map((topic) => ({ topic }));

  const sem3Oldest = filterAndSortTopicGroups(groups, 3, "oldest", SAMPLE_CATALOG);
  assert.deepEqual(
    sem3Oldest.groups.map((g) => g.topic),
    ["Stacks", "Queues", "Trees", "Graphs"],
  );

  const sem3Latest = filterAndSortTopicGroups(groups, 3, "latest", SAMPLE_CATALOG);
  assert.deepEqual(
    sem3Latest.groups.map((g) => g.topic),
    ["Graphs", "Trees", "Queues", "Stacks"],
  );

  const sem2Oldest = filterAndSortTopicGroups(groups, 2, "oldest", SAMPLE_CATALOG);
  assert.deepEqual(
    sem2Oldest.groups.map((g) => g.topic),
    ["Arrays", "Strings", "Recursion", "Linked Lists"],
  );

  const sem2Latest = filterAndSortTopicGroups(groups, 2, "latest", SAMPLE_CATALOG);
  assert.deepEqual(
    sem2Latest.groups.map((g) => g.topic),
    ["Linked Lists", "Recursion", "Strings", "Arrays"],
  );
});

test("Case 7 & 9: Switching semesters excludes other semester and isolates unassigned topics", () => {
  const groups = [
    { topic: "Arrays" },
    { topic: "Stacks" },
    { topic: "Mystery New Topic" },
  ];

  const sem2 = filterAndSortTopicGroups(groups, 2, "oldest", SAMPLE_CATALOG);
  assert.deepEqual(sem2.groups.map((g) => g.topic), ["Arrays"]);
  assert.deepEqual(sem2.unassignedTopics, ["Mystery New Topic"]);

  const sem3 = filterAndSortTopicGroups(groups, 3, "oldest", SAMPLE_CATALOG);
  assert.deepEqual(sem3.groups.map((g) => g.topic), ["Stacks"]);
  assert.deepEqual(sem3.unassignedTopics, ["Mystery New Topic"]);
});

test("Case 8 & 10: Semester progress counts distinct questions independently of filters", () => {
  const questions = [
    { problem_key: "lc:two-sum", topic: "Arrays", solved: true },
    { problem_key: "lc:two-sum", topic: "Arrays", solved: true }, // duplicate key ignored
    { problem_key: "gfg:reverse-ll", topic: "Linked Lists", solved: false },
    { problem_key: "lc:valid-parens", topic: "Stacks", solved: true },
    { problem_key: "lc:level-order", topic: "Trees", solved: false },
    { problem_key: "gfg:bfs", topic: "Graphs", solved: true },
    { problem_key: "lc:unknown", topic: "Unmapped Topic", solved: true }, // excluded
  ];

  const sem2 = computeSemesterProgress(questions, 2, SAMPLE_CATALOG);
  assert.deepEqual(sem2, {
    semester: 2,
    topicCount: 2,
    totalQuestions: 2,
    solvedQuestions: 1,
    completionPct: 50,
  });

  const sem3 = computeSemesterProgress(questions, 3, SAMPLE_CATALOG);
  assert.deepEqual(sem3, {
    semester: 3,
    topicCount: 3,
    totalQuestions: 3,
    solvedQuestions: 2,
    completionPct: 67,
  });
});

test("Empty catalog reports all topics as unassigned without fabricating stats", () => {
  const result = filterAndSortTopicGroups(
    [{ topic: "Arrays" }, { topic: "Stacks" }],
    3,
    "latest",
    [],
  );
  assert.deepEqual(result.groups, []);
  assert.deepEqual(result.unassignedTopics, ["Arrays", "Stacks"]);

  const progress = computeSemesterProgress(
    [{ problem_key: "lc:a", topic: "Arrays", solved: true }],
    3,
    [],
  );
  assert.deepEqual(progress, {
    semester: 3,
    topicCount: 0,
    totalQuestions: 0,
    solvedQuestions: 0,
    completionPct: 0,
  });
});
