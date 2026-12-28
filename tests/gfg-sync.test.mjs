import assert from "node:assert/strict";
import test from "node:test";

import {
  extractNormalizedSlug,
  matchSubmissionsToQuestions,
  parseGfgSubmissionsResponse,
  parseGfgTimestamp,
  pickEarliestTimestamp,
} from "../src/lib/gfg-parser.ts";

test("1. Top-level result with nested difficulty groups (School, Basic, Easy, Medium, Hard)", () => {
  const payload = {
    status: "success",
    count: 3,
    result: {
      School: {
        h1: { pname: "Sum of Series", slug: "sum-of-series2811", user_subtime: 1700000000 },
      },
      Easy: {
        h2: { pname: "Two Sum GFG", slug: "key-pair5616", questionUrl: "https://www.geeksforgeeks.org/problems/key-pair5616/1", user_subtime: 1700001000 },
      },
      Hard: {
        h3: { pname: "Edit Distance", slug: "edit-distance3702", user_subtime: 1700002000 },
      },
    },
  };
  const parsed = parseGfgSubmissionsResponse(payload);
  assert.equal(parsed.schemaRecognized, true);
  assert.equal(parsed.submissions.length, 3);
  assert.deepEqual(
    parsed.submissions.map((s) => s.slug).sort(),
    ["edit-distance3702", "key-pair5616", "sum-of-series2811"],
  );
  assert.equal(parsed.missingTimestamps, 0);
});

test("2. Nested data.result shape", () => {
  const payload = {
    data: {
      result: {
        Medium: [
          { title: "Coin Change", slug: "coin-change2448", user_subtime: "1700003000" },
        ],
      },
    },
  };
  const parsed = parseGfgSubmissionsResponse(payload);
  assert.equal(parsed.schemaRecognized, true);
  assert.equal(parsed.submissions.length, 1);
  assert.equal(parsed.submissions[0].slug, "coin-change2448");
});

test("3 & 4. solvedStats shape with nested .questions arrays and numeric metadata ignored", () => {
  const payload = {
    solvedStats: {
      easy: {
        count: 2,
        questions: [
          { question: "Reverse a Linked List", questionUrl: "https://www.geeksforgeeks.org/problems/reverse-a-linked-list/1" },
          { question: "Rotate Array", questionUrl: "https://www.geeksforgeeks.org/problems/rotate-array-by-n-elements/0" },
        ],
      },
      medium: {
        count: 0,
        questions: [],
      },
    },
  };
  const parsed = parseGfgSubmissionsResponse(payload);
  assert.equal(parsed.schemaRecognized, true);
  assert.equal(parsed.submissions.length, 2);
  assert.deepEqual(
    parsed.submissions.map((s) => s.slug).sort(),
    ["reverse-a-linked-list", "rotate-array-by-n-elements"],
  );
});

test("5. Submission containing pname, slug and user_subtime parses timestamp correctly", () => {
  const ts = parseGfgTimestamp(1735000000);
  assert.equal(ts, new Date(1735000000 * 1000).toISOString());
  assert.equal(parseGfgTimestamp(1735000000000), new Date(1735000000000).toISOString());
  assert.equal(parseGfgTimestamp("not-a-date"), null);
});

test("6. GFG URL normalization handles /0, /1, trailing slashes, queries, hashes, percent-encoding", () => {
  assert.equal(
    extractNormalizedSlug("https://www.geeksforgeeks.org/problems/rotate-array-by-n-elements/0?ref=track#top", "GeeksforGeeks"),
    "rotate-array-by-n-elements",
  );
  assert.equal(
    extractNormalizedSlug("https://www.geeksforgeeks.org/problems/reverse-a-linked-list/1/", "GeeksforGeeks"),
    "reverse-a-linked-list",
  );
  assert.equal(
    extractNormalizedSlug("https://practice.geeksforgeeks.org/problem/coin-change2448/", "GeeksforGeeks"),
    "coin-change2448",
  );
  assert.equal(
    extractNormalizedSlug("coin%2Dchange%2D2", "GeeksforGeeks"),
    "coin-change-2",
  );
  // LeetCode leading problem number still stripped cleanly
  assert.equal(extractNormalizedSlug("1-two-sum", "LeetCode"), "two-sum");
});

test("7 & 8. Slug match takes priority; unambiguous title fallback succeeds", () => {
  const dbQuestions = [
    { problem_key: "gfg:rotate-array", title: "Rotate Array", url: "https://www.geeksforgeeks.org/problems/rotate-array-by-n-elements/0", difficulty: "Medium", canonical_key: null },
    { problem_key: "gfg:subarray-sum", title: "Subarray with Given Sum", url: "https://www.geeksforgeeks.org/problems/legacy-slug-99/1", difficulty: "Easy", canonical_key: null },
  ];
  const submissions = [
    { title: "Different Title", slug: "rotate-array-by-n-elements", url: "https://www.geeksforgeeks.org/problems/rotate-array-by-n-elements/1", solved_at: null },
    { title: "Subarray with given sum!", slug: "new-renamed-slug", url: "https://www.geeksforgeeks.org/problems/new-renamed-slug/1", solved_at: null },
  ];
  const res = matchSubmissionsToQuestions("GeeksforGeeks", submissions, dbQuestions);
  assert.equal(res.matched.length, 2);
  assert.equal(res.matched[0].matchedBy, "slug");
  assert.equal(res.matched[1].matchedBy, "title");
  assert.equal(res.ambiguousMatches.length, 0);
});

test("9. Ambiguous title fallback matches are REJECTED", () => {
  const dbQuestions = [
    { problem_key: "gfg:dup-1", title: "Reverse List", url: "https://www.geeksforgeeks.org/problems/rev-a/1", difficulty: "Easy", canonical_key: null },
    { problem_key: "gfg:dup-2", title: "Reverse List", url: "https://www.geeksforgeeks.org/problems/rev-b/1", difficulty: "Medium", canonical_key: null },
  ];
  const submissions = [
    { title: "Reverse List", slug: "completely-other-slug", url: "https://www.geeksforgeeks.org/problems/completely-other-slug/1", solved_at: null },
  ];
  const res = matchSubmissionsToQuestions("GeeksforGeeks", submissions, dbQuestions);
  assert.equal(res.matched.length, 0);
  assert.equal(res.ambiguousMatches.length, 2);
});

test("13 & 14. Valid empty response vs unexpected API schema", () => {
  const validEmpty = parseGfgSubmissionsResponse({ status: "success", count: 0, result: {} });
  assert.equal(validEmpty.schemaRecognized, true);
  assert.equal(validEmpty.submissions.length, 0);

  const unexpected = parseGfgSubmissionsResponse({ foo: "bar", items: [1, 2, 3] });
  assert.equal(unexpected.schemaRecognized, false);

  assert.throws(
    () => parseGfgSubmissionsResponse({ status: "error", message: "User not found" }),
    /User not found/,
  );
});

test("E2E Regression: 1 GFG + 2 LeetCode solved => 3/3 solved with zero duplicates on repeat sync", () => {
  const dbProblems = [
    { problem_key: "gfg:rotate-array", platform: "GeeksforGeeks", title: "Rotate Array", url: "https://www.geeksforgeeks.org/problems/rotate-array-by-n-elements/0", difficulty: "Medium", canonical_key: null },
    { problem_key: "lc:two-sum", platform: "LeetCode", title: "Two Sum", url: "https://leetcode.com/problems/two-sum/", difficulty: "Easy", canonical_key: null },
    { problem_key: "lc:valid-parentheses", platform: "LeetCode", title: "Valid Parentheses", url: "https://leetcode.com/problems/valid-parentheses/", difficulty: "Easy", canonical_key: null },
  ];

  // Simulate GFG returning solvedStats shape (which previously dropped ALL questions!)
  const gfgPayload = {
    solvedStats: {
      medium: {
        count: 1,
        questions: [
          {
            question: "Rotate Array",
            questionUrl: "https://www.geeksforgeeks.org/problems/rotate-array-by-n-elements/1",
            user_subtime: 1735000000,
          },
        ],
      },
    },
  };
  const gfgParsed = parseGfgSubmissionsResponse(gfgPayload);
  assert.equal(gfgParsed.submissions.length, 1);

  const lcSubs = [
    { title: "Two Sum", slug: "two-sum", url: "https://leetcode.com/problems/two-sum/", solved_at: "2026-12-20T10:00:00.000Z" },
    { title: "Valid Parentheses", slug: "valid-parentheses", url: "https://leetcode.com/problems/valid-parentheses/", solved_at: "2026-12-20T11:00:00.000Z" },
  ];

  const solvedProblemsTable = new Map(); // key = problem_key, value = { source, solved_at }

  function runSync() {
    const gfgMatch = matchSubmissionsToQuestions(
      "GeeksforGeeks",
      gfgParsed.submissions,
      dbProblems.filter((p) => p.platform === "GeeksforGeeks"),
    );
    for (const m of gfgMatch.matched) {
      if (!solvedProblemsTable.has(m.question.problem_key)) {
        solvedProblemsTable.set(m.question.problem_key, {
          source: "geeksforgeeks",
          solved_at: m.submission.solved_at,
        });
      }
    }

    const lcMatch = matchSubmissionsToQuestions(
      "LeetCode",
      lcSubs,
      dbProblems.filter((p) => p.platform === "LeetCode"),
    );
    for (const m of lcMatch.matched) {
      if (!solvedProblemsTable.has(m.question.problem_key)) {
        solvedProblemsTable.set(m.question.problem_key, {
          source: "leetcode",
          solved_at: m.submission.solved_at,
        });
      }
    }
  }

  runSync();
  assert.equal(solvedProblemsTable.size, 3);
  assert.equal(solvedProblemsTable.get("gfg:rotate-array").source, "geeksforgeeks");
  assert.equal(solvedProblemsTable.get("lc:two-sum").source, "leetcode");
  assert.equal(solvedProblemsTable.get("lc:valid-parentheses").source, "leetcode");

  // Repeat sync must NOT duplicate records or change original solved_at
  const firstGfgTimestamp = solvedProblemsTable.get("gfg:rotate-array").solved_at;
  runSync();
  assert.equal(solvedProblemsTable.size, 3);
  assert.equal(solvedProblemsTable.get("gfg:rotate-array").solved_at, firstGfgTimestamp);
});

test("Resubmissions across multiple days collapse to 1 unique solve with EARLIEST timestamp (newest-first LeetCode)", () => {
  const dbQuestions = [
    { problem_key: "lc:two-sum", title: "Two Sum", url: "https://leetcode.com/problems/two-sum/", difficulty: "Easy", canonical_key: null },
  ];
  // Simulate LeetCode returning 5 accepted submissions newest-first across 5 different days
  const subs = [
    { title: "Two Sum", slug: "two-sum", url: "https://leetcode.com/problems/two-sum/", solved_at: "2026-12-28T12:00:00.000Z" },
    { title: "Two Sum", slug: "two-sum", url: "https://leetcode.com/problems/two-sum/", solved_at: "2026-12-25T12:00:00.000Z" },
    { title: "Two Sum", slug: "two-sum", url: "https://leetcode.com/problems/two-sum/", solved_at: "2026-12-22T12:00:00.000Z" },
    { title: "Two Sum", slug: "two-sum", url: "https://leetcode.com/problems/two-sum/", solved_at: "2026-12-20T09:30:00.000Z" },
    { title: "Two Sum", slug: "two-sum", url: "https://leetcode.com/problems/two-sum/", solved_at: "2026-12-26T12:00:00.000Z" },
  ];

  const res = matchSubmissionsToQuestions("LeetCode", subs, dbQuestions);
  assert.equal(res.matched.length, 1);
  assert.equal(res.resubmissionsCollapsed, 4);
  assert.equal(res.matched[0].submission.solved_at, "2026-12-20T09:30:00.000Z");
  assert.equal(res.unmatchedSubmissions.length, 0);
  assert.equal(res.ambiguousMatches.length, 0);
});

test("Previously To-do question is recovered via successful resubmission on title fallback without false ambiguity", () => {
  const dbQuestions = [
    { problem_key: "gfg:subarray-sum", title: "Subarray with Given Sum", url: "https://www.geeksforgeeks.org/problems/legacy-slug/1", difficulty: "Easy", canonical_key: null },
  ];
  // Same single question resubmitted twice under a renamed slug
  const subs = [
    { title: "Subarray with Given Sum", slug: "new-slug", url: "https://www.geeksforgeeks.org/problems/new-slug/1", solved_at: "2026-12-28T10:00:00.000Z" },
    { title: "Subarray with Given Sum", slug: "new-slug", url: "https://www.geeksforgeeks.org/problems/new-slug/1", solved_at: "2026-12-10T08:00:00.000Z" },
  ];

  const res = matchSubmissionsToQuestions("GeeksforGeeks", subs, dbQuestions);
  assert.equal(res.matched.length, 1);
  assert.equal(res.ambiguousMatches.length, 0);
  assert.equal(res.matched[0].matchedBy, "title");
  assert.equal(res.matched[0].submission.solved_at, "2026-12-10T08:00:00.000Z");
});

test("pickEarliestTimestamp preserves earlier date, fills null, and ignores invalid timestamps", () => {
  assert.equal(
    pickEarliestTimestamp("2026-12-10T00:00:00.000Z", "2026-12-20T00:00:00.000Z"),
    "2026-12-10T00:00:00.000Z",
  );
  assert.equal(
    pickEarliestTimestamp("2026-12-20T00:00:00.000Z", "2026-12-10T00:00:00.000Z"),
    "2026-12-10T00:00:00.000Z",
  );
  assert.equal(pickEarliestTimestamp(null, "2026-12-10T00:00:00.000Z"), "2026-12-10T00:00:00.000Z");
  assert.equal(pickEarliestTimestamp("2026-12-10T00:00:00.000Z", null), "2026-12-10T00:00:00.000Z");
  assert.equal(pickEarliestTimestamp("invalid", "2026-12-10T00:00:00.000Z"), "2026-12-10T00:00:00.000Z");
});
