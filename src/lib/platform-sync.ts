import { getDatabase } from "@/lib/db";
import type { Platform } from "@/lib/data";
import {
  extractNormalizedSlug,
  matchSubmissionsToQuestions,
  parseGfgSubmissionsResponse,
  type MatchableQuestion,
  type NormalizedSubmission,
} from "@/lib/gfg-parser";
import { dateKeyIST, isValidDifficulty, pointsForDifficulty } from "@/lib/scoring";

async function fetchWithRetry(url: string, init: RequestInit, retries = 2): Promise<Response> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= retries; attempt += 1) {
    try {
      const response = await fetch(url, init);
      if (response.status === 429 || response.status >= 500) {
        if (attempt < retries) {
          const delayMs = 600 * Math.pow(2, attempt);
          await new Promise((resolve) => setTimeout(resolve, delayMs));
          continue;
        }
      }
      return response;
    } catch (error) {
      lastError = error;
      if (attempt < retries) {
        const delayMs = 600 * Math.pow(2, attempt);
        await new Promise((resolve) => setTimeout(resolve, delayMs));
        continue;
      }
    }
  }
  throw lastError instanceof Error ? lastError : new Error("Network request failed after retries.");
}

async function leetcodeSolved(username: string): Promise<{
  submissions: NormalizedSubmission[];
  rawCount: number;
  missingTimestamps: number;
  coverage: string;
}> {
  const query =
    "query recentAcSubmissionList($username: String!, $limit: Int!) { recentAcSubmissionList(username: $username, limit: $limit) { title titleSlug timestamp } }";

  // Request up to 100 recent accepted submissions so resubmissions don't push older solves out of the window.
  // Fall back to 20 if upstream rejects the larger limit.
  let list: unknown = null;
  let usedLimit = 100;
  for (const limit of [100, 20]) {
    const response = await fetchWithRetry("https://leetcode.com/graphql", {
      method: "POST",
      headers: { "content-type": "application/json", referer: "https://leetcode.com/" },
      body: JSON.stringify({ query, variables: { username, limit } }),
      cache: "no-store",
    });
    if (!response.ok) {
      if (limit === 100) continue;
      throw new Error(`LeetCode returned ${response.status}.`);
    }
    const json = await response.json();
    if (Array.isArray(json?.data?.recentAcSubmissionList)) {
      list = json.data.recentAcSubmissionList;
      usedLimit = limit;
      break;
    }
    if (limit === 20) {
      throw new Error("LeetCode could not find that public profile.");
    }
  }

  const arr = (list as { title?: string; titleSlug?: string; timestamp?: string }[]) ?? [];
  let missingTimestamps = 0;
  const submissions = arr
    .map((item) => {
      const slug = extractNormalizedSlug(item.titleSlug ?? "", "LeetCode");
      const numeric = item.timestamp ? Number(item.timestamp) : NaN;
      const solvedAt =
        Number.isFinite(numeric) && numeric > 0
          ? new Date(numeric * (numeric < 10_000_000_000 ? 1000 : 1)).toISOString()
          : null;
      if (!solvedAt) missingTimestamps += 1;
      return {
        title: item.title ?? "",
        slug,
        url: item.titleSlug ? `https://leetcode.com/problems/${item.titleSlug}/` : "",
        solved_at: solvedAt,
      };
    })
    .filter((item: NormalizedSubmission) => item.title || item.slug);

  return { submissions, rawCount: arr.length, missingTimestamps, coverage: `recent-${usedLimit}` };
}

async function gfgSolved(username: string): Promise<{
  submissions: NormalizedSubmission[];
  rawCount: number;
  missingTimestamps: number;
  coverage: string;
}> {
  const response = await fetchWithRetry(
    "https://practiceapi.geeksforgeeks.org/api/v1/user/problems/submissions/",
    {
      method: "POST",
      headers: {
        "content-type": "application/json",
        accept: "application/json, text/plain, */*",
        origin: "https://www.geeksforgeeks.org",
        referer: "https://www.geeksforgeeks.org/",
        "user-agent":
          "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
      },
      body: JSON.stringify({ handle: username, requestType: "", year: "", month: "" }),
      cache: "no-store",
    },
  );
  if (!response.ok) {
    throw new Error(`GeeksforGeeks returned ${response.status} while reading solved problems.`);
  }

  const json = await response.json();
  const parsed = parseGfgSubmissionsResponse(json);

  if (!parsed.schemaRecognized) {
    throw new Error(
      "GeeksforGeeks returned an unexpected response format. Sync aborted instead of marking questions unsolved.",
    );
  }

  const reportedCount = Number((json as { count?: unknown } | null)?.count ?? 0);
  if (parsed.submissions.length === 0 && Number.isFinite(reportedCount) && reportedCount > 0) {
    throw new Error(
      `GeeksforGeeks reported ${reportedCount} solved problems but returned no parseable problem records.`,
    );
  }

  return {
    submissions: parsed.submissions,
    rawCount: parsed.rawCount,
    missingTimestamps: parsed.missingTimestamps,
    coverage: "all-public-solved",
  };
}

type ExistingSolveRow = {
  problem_key: string;
  canonical_key: string | null;
  duplicate_of_problem_key: string | null;
};

function isMissingColumnError(error: unknown): boolean {
  const msg = error instanceof Error ? error.message : String(error);
  return msg.includes("does not exist") && msg.toLowerCase().includes("column");
}

export async function syncPlatformForUser(userId: string, platform: Platform, username: string) {
  const sql = getDatabase();
  const fetched =
    platform === "LeetCode" ? await leetcodeSolved(username) : await gfgSolved(username);

  let questions: MatchableQuestion[] = [];
  let existingSolves: ExistingSolveRow[] = [];
  let hasM3Schema = true;

  try {
    const [rawQuestions, rawExistingSolves] = await Promise.all([
      sql`
        select problem_key, title, url, difficulty, canonical_key
        from public.problems
        where platform = ${platform}
      `,
      sql`
        select problem_key, canonical_key, duplicate_of_problem_key
        from public.solved_problems
        where user_id = ${userId}
      `,
    ]);
    questions = rawQuestions as MatchableQuestion[];
    existingSolves = rawExistingSolves as ExistingSolveRow[];
  } catch (error) {
    if (!isMissingColumnError(error)) throw error;
    // Backward-compatible fallback for databases where M3 migration has not been applied yet
    hasM3Schema = false;
    const [rawQuestions, rawExistingSolves] = await Promise.all([
      sql`
        select problem_key, title, url, difficulty
        from public.problems
        where platform = ${platform}
      `,
      sql`
        select problem_key
        from public.solved_problems
        where user_id = ${userId}
      `,
    ]);
    questions = (rawQuestions as Omit<MatchableQuestion, "canonical_key">[]).map((q) => ({
      ...q,
      canonical_key: null,
    }));
    existingSolves = (rawExistingSolves as { problem_key: string }[]).map((s) => ({
      problem_key: s.problem_key,
      canonical_key: null,
      duplicate_of_problem_key: null,
    }));
  }

  const existingByProblemKey = new Set(existingSolves.map((row) => row.problem_key));
  const primaryByCanonicalKey = new Map<string, string>();
  for (const row of existingSolves) {
    if (row.canonical_key && !row.duplicate_of_problem_key) {
      primaryByCanonicalKey.set(row.canonical_key, row.problem_key);
    }
  }

  const matchResult = matchSubmissionsToQuestions(platform, fetched.submissions, questions);
  const source = platform === "LeetCode" ? "leetcode" : "geeksforgeeks";

  let newSolves = 0;
  let alreadySolved = 0;
  let duplicateCrossPlatform = 0;
  let missingDifficultyCount = 0;

  const inserts: {
    problem_key: string;
    solved_at: string | null;
    first_solved_date: string | null;
    difficulty_snapshot: string | null;
    difficulty_missing: boolean;
    overall_points_awarded: number;
    workload_points: number;
    canonical_key: string | null;
    duplicate_of_problem_key: string | null;
  }[] = [];

  for (const { question, submission } of matchResult.matched) {
    const validDiff = isValidDifficulty(question.difficulty);
    const diffSnapshot = validDiff ? question.difficulty : null;
    if (!validDiff) missingDifficultyCount += 1;

    const canonicalKey = question.canonical_key?.trim() || null;
    let duplicateOf: string | null = null;
    if (canonicalKey && primaryByCanonicalKey.has(canonicalKey)) {
      const existingOwner = primaryByCanonicalKey.get(canonicalKey)!;
      if (existingOwner !== question.problem_key) {
        duplicateOf = existingOwner;
        duplicateCrossPlatform += 1;
      }
    }

    const basePts = validDiff && !duplicateOf ? pointsForDifficulty(diffSnapshot) : 0;
    const solvedAt = submission.solved_at;
    const firstSolvedDate = solvedAt ? dateKeyIST(solvedAt) : null;

    if (existingByProblemKey.has(question.problem_key)) {
      alreadySolved += 1;
    } else {
      newSolves += 1;
      existingByProblemKey.add(question.problem_key);
      if (canonicalKey && !duplicateOf) {
        primaryByCanonicalKey.set(canonicalKey, question.problem_key);
      }
    }

    inserts.push({
      problem_key: question.problem_key,
      solved_at: solvedAt,
      first_solved_date: firstSolvedDate,
      difficulty_snapshot: diffSnapshot,
      difficulty_missing: !validDiff,
      overall_points_awarded: basePts,
      workload_points: basePts,
      canonical_key: canonicalKey,
      duplicate_of_problem_key: duplicateOf,
    });
  }

  // First-solve-only & idempotent insert:
  // NEVER overwrite existing solved_at, first_solved_date, or awarded points.
  for (let offset = 0; offset < inserts.length; offset += 20) {
    const chunk = inserts.slice(offset, offset + 20);
    await Promise.all(
      chunk.map((item) =>
        hasM3Schema
          ? sql`
              insert into public.solved_problems (
                user_id,
                problem_key,
                solved_at,
                source,
                first_solved_date,
                difficulty_snapshot,
                overall_points_awarded,
                workload_points,
                canonical_key,
                duplicate_of_problem_key,
                difficulty_missing
              )
              values (
                ${userId},
                ${item.problem_key},
                ${item.solved_at},
                ${source},
                ${item.first_solved_date},
                ${item.difficulty_snapshot},
                ${item.overall_points_awarded},
                ${item.workload_points},
                ${item.canonical_key},
                ${item.duplicate_of_problem_key},
                ${item.difficulty_missing}
              )
              on conflict (user_id, problem_key) do update set
                solved_at = case
                  when public.solved_problems.solved_at is null then excluded.solved_at
                  when excluded.solved_at is not null and excluded.solved_at < public.solved_problems.solved_at then excluded.solved_at
                  else public.solved_problems.solved_at
                end,
                first_solved_date = case
                  when public.solved_problems.first_solved_date is null then excluded.first_solved_date
                  when excluded.first_solved_date is not null and excluded.first_solved_date < public.solved_problems.first_solved_date then excluded.first_solved_date
                  else public.solved_problems.first_solved_date
                end
            `
          : sql`
              insert into public.solved_problems (user_id, problem_key, solved_at, source)
              values (${userId}, ${item.problem_key}, ${item.solved_at}, ${source})
              on conflict (user_id, problem_key) do update set
                solved_at = case
                  when public.solved_problems.solved_at is null then excluded.solved_at
                  when excluded.solved_at is not null and excluded.solved_at < public.solved_problems.solved_at then excluded.solved_at
                  else public.solved_problems.solved_at
                end
            `,
      ),
    );
  }

  return {
    matched: inserts.length,
    newSolves,
    recoveredSolves: newSolves,
    alreadySolved,
    resubmissionsCollapsed: matchResult.resubmissionsCollapsed,
    duplicateCrossPlatform,
    missingDifficultyCount,
    missingTimestampCount: fetched.missingTimestamps,
    upstreamCount: fetched.rawCount,
    parsedCount: fetched.submissions.length,
    dbQuestionsScanned: questions.length,
    unmatchedCount: matchResult.unmatchedSubmissions.length,
    ambiguousCount: matchResult.ambiguousMatches.length,
    scanned: fetched.submissions.length,
    untracked:
      platform === "GeeksforGeeks" ? matchResult.unmatchedSubmissions.length : undefined,
    coverage: fetched.coverage,
    schemaMode: hasM3Schema ? "m3" : "legacy-fallback",
  };
}
