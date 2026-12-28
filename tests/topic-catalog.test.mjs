import assert from "node:assert/strict";
import test from "node:test";

import {
  classifyTopic,
  computeSemesterProgress,
  DEFAULT_SEMESTER_FILTER,
  DEFAULT_TOPIC_SORT,
  filterAndSortTopicGroups,
  SEMESTER_BOUNDARY_TOPIC,
  TOPIC_CATALOG,
} from "../src/lib/topic-catalog.ts";

test("Defaults match spec: Semester=All, Sort Order=Latest", () => {
  assert.equal(DEFAULT_SEMESTER_FILTER, "All");
  assert.equal(DEFAULT_TOPIC_SORT, "latest");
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
