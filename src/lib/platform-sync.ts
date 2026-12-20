import { getDatabase } from "@/lib/db";
import { slugFromUrl, type Platform } from "@/lib/data";
import { dateKeyIST, isValidDifficulty, pointsForDifficulty } from "@/lib/scoring";

type SolvedItem = { title: string; slug: string; url: string; solved_at: string | null };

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

async function leetcodeSolved(username: string): Promise<SolvedItem[]> {
  const response = await fetchWithRetry("https://leetcode.com/graphql", {
    method: "POST",
    headers: { "content-type": "application/json", referer: "https://leetcode.com/" },
    body: JSON.stringify({
      query: "query recentAcSubmissionList($username: String!, $limit: Int!) { recentAcSubmissionList(username: $username, limit: $limit) { title titleSlug timestamp } }",
      variables: { username, limit: 20 },
    }),
    cache: "no-store",
  });
  if (!response.ok) throw new Error(`LeetCode returned ${response.status}.`);
  const json = await response.json();
  const list = json?.data?.recentAcSubmissionList;
  if (!Array.isArray(list)) throw new Error("LeetCode could not find that public profile.");
  return list.map((item: { title?: string; titleSlug?: string; timestamp?: string }) => ({
    title: item.title ?? "",
    slug: item.titleSlug ?? "",
    url: item.titleSlug ? `https://leetcode.com/problems/${item.titleSlug}/` : "",
    solved_at: item.timestamp ? new Date(Number(item.timestamp) * 1000).toISOString() : null,
  })).filter((item: SolvedItem) => item.title || item.slug);
}

async function gfgSolved(username: string): Promise<SolvedItem[]> {
  const response = await fetchWithRetry("https://practiceapi.geeksforgeeks.org/api/v1/user/problems/submissions/", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      accept: "application/json, text/plain, */*",
      origin: "https://www.geeksforgeeks.org",
      referer: "https://www.geeksforgeeks.org/",
      "user-agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
    },
    body: JSON.stringify({ handle: username, requestType: "", year: "", month: "" }),
    cache: "no-store",
  });
  if (!response.ok) throw new Error(`GeeksforGeeks returned ${response.status} while reading solved problems.`);
  const json = await response.json();
  const grouped = json?.result ?? json?.data?.result ?? json?.solvedStats ?? {};
  const list = Object.values(grouped).flatMap((group) => {
    if (Array.isArray(group)) return group;
    return group && typeof group === "object" ? Object.values(group) : [];
  }) as {
    question?: string;
    title?: string;
    pname?: string;
    slug?: string;
    questionUrl?: string;
    url?: string;
    solvedAt?: string;
    user_subtime?: number | string;
    created_date?: string;
    timestamp?: string | number;
  }[];
  if (json?.status && json.status !== "success") throw new Error(json.message || "GeeksforGeeks could not find that profile.");
  if (!list.length && Number(json?.count ?? 0) > 0) throw new Error("GeeksforGeeks returned a total count but no detailed solved problems.");
  return list.map((item) => {
    const rawDate = item.solvedAt ?? item.user_subtime ?? item.created_date ?? item.timestamp;
    const slug = item.slug ?? "";
    const url = item.questionUrl ?? item.url ?? (slug ? `https://www.geeksforgeeks.org/problems/${encodeURIComponent(slug)}/1` : "");
    let solvedAt: string | null = null;
    if (rawDate !== undefined && rawDate !== null && String(rawDate)) {
      const numeric = Number(rawDate);
      const parsed = typeof rawDate === "number" || /^\d+$/.test(String(rawDate))
        ? new Date(numeric * (numeric < 10_000_000_000 ? 1000 : 1))
        : new Date(String(rawDate));
      if (!Number.isNaN(parsed.getTime())) solvedAt = parsed.toISOString();
    }
    return { title: item.pname ?? item.question ?? item.title ?? slug, slug: slug || slugFromUrl(url), url, solved_at: solvedAt };
  }).filter((item: SolvedItem) => item.title && item.url);
}

function normalizeTitle(value: string) { return value.toLowerCase().replace(/[^a-z0-9]/g, ""); }
function normalizeSlug(value: string, platform: Platform) {
  const slug = value.toLowerCase();
  return platform === "LeetCode" ? slug.replace(/^\d+-/, "") : slug;
}

type QuestionRow = {
  problem_key: string;
  title: string;
  url: string;
  difficulty: string | null;
  canonical_key: string | null;
};

type ExistingSolveRow = {
  problem_key: string;
  canonical_key: string | null;
  duplicate_of_problem_key: string | null;
};

export async function syncPlatformForUser(userId: string, platform: Platform, username: string) {
  const sql = getDatabase();
  const [submitted, rawQuestions, rawExistingSolves] = await Promise.all([
    platform === "LeetCode" ? leetcodeSolved(username) : gfgSolved(username),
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
  const questions = rawQuestions as QuestionRow[];
  const existingSolves = rawExistingSolves as ExistingSolveRow[];

  const existingByProblemKey = new Set(existingSolves.map((row) => row.problem_key));
  const primaryByCanonicalKey = new Map<string, string>();
  for (const row of existingSolves) {
    if (row.canonical_key && !row.duplicate_of_problem_key) {
      primaryByCanonicalKey.set(row.canonical_key, row.problem_key);
    }
  }

  const answersBySlug = new Map<string, SolvedItem>();
  const answersByTitle = new Map<string, SolvedItem>();
  for (const item of submitted) {
    if (item.slug) answersBySlug.set(normalizeSlug(item.slug, platform), item);
    if (item.title) answersByTitle.set(normalizeTitle(item.title), item);
  }

  const source = platform === "LeetCode" ? "leetcode" : "geeksforgeeks";
  const matched: {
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

  let newSolves = 0;
  let duplicateCrossPlatform = 0;
  let missingDifficultyCount = 0;

  for (const question of questions) {
    const item =
      answersBySlug.get(normalizeSlug(slugFromUrl(question.url), platform)) ??
      answersByTitle.get(normalizeTitle(question.title));
    if (!item) continue;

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
    const solvedAt = item.solved_at;
    const firstSolvedDate = solvedAt ? dateKeyIST(solvedAt) : null;

    if (!existingByProblemKey.has(question.problem_key)) {
      newSolves += 1;
      if (canonicalKey && !duplicateOf) {
        primaryByCanonicalKey.set(canonicalKey, question.problem_key);
      }
    }

    matched.push({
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
  // Only backfill solved_at/first_solved_date if the existing row had null.
  for (let offset = 0; offset < matched.length; offset += 20) {
    await Promise.all(
      matched.slice(offset, offset + 20).map((item) => sql`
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
          solved_at = coalesce(public.solved_problems.solved_at, excluded.solved_at),
          first_solved_date = coalesce(public.solved_problems.first_solved_date, excluded.first_solved_date)
      `),
    );
  }

  return {
    matched: matched.length,
    newSolves,
    duplicateCrossPlatform,
    missingDifficultyCount,
    scanned: submitted.length,
    untracked: platform === "GeeksforGeeks" ? Math.max(0, submitted.length - matched.length) : undefined,
    coverage: platform === "LeetCode" ? "recent-20" : "all-public-solved",
  };
}
