export type NormalizedSubmission = {
  title: string;
  slug: string;
  url: string;
  solved_at: string | null;
};

export type GfgParseResult = {
  submissions: NormalizedSubmission[];
  rawCount: number;
  missingTimestamps: number;
  schemaRecognized: boolean;
};

export type MatchableQuestion = {
  problem_key: string;
  title: string;
  url: string;
  difficulty: string | null;
  canonical_key: string | null;
};

export type MatchResult<Q extends MatchableQuestion = MatchableQuestion> = {
  matched: { question: Q; submission: NormalizedSubmission; matchedBy: "slug" | "title" }[];
  unmatchedSubmissions: NormalizedSubmission[];
  ambiguousMatches: { questionKey: string; title: string; reason: string }[];
  resubmissionsCollapsed: number;
};

/**
 * Returns the earliest reliable ISO timestamp from two candidates.
 * Never replaces a known valid timestamp with null or a later resubmission.
 */
export function pickEarliestTimestamp(a: string | null, b: string | null): string | null {
  if (!a) return b;
  if (!b) return a;
  const ta = Date.parse(a);
  const tb = Date.parse(b);
  if (Number.isNaN(ta)) return Number.isNaN(tb) ? null : b;
  if (Number.isNaN(tb)) return a;
  return ta <= tb ? a : b;
}

const NON_PROBLEM_KEYS = new Set([
  "count",
  "total",
  "status",
  "message",
  "code",
  "page",
  "limit",
]);

function safeDecode(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

export function normalizeQuestionTitle(value: string): string {
  return safeDecode(value)
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
}

/**
 * Extracts and normalizes a stable GeeksforGeeks problem slug from either a raw slug
 * or a full GFG URL. Handles:
 * - Percent-encoding (%20, etc.)
 * - Query strings (?...) and hash fragments (#...)
 * - /problems/<slug>/0, /problems/<slug>/1, /problem/<slug>/
 * - Trailing slashes and numeric version suffixes (/0, /1, /2)
 * - Case and whitespace differences
 */
export function normalizeGfgSlug(input: string): string {
  if (!input) return "";
  let raw = safeDecode(input.trim()).toLowerCase();

  // Strip query string and fragment
  raw = raw.split(/[?#]/)[0] ?? "";

  // Extract path after /problems/ or /problem/ if a URL or path was passed
  const problemMatch = raw.match(/\/problems?\/([^/]+)(?:\/|$)/i);
  if (problemMatch?.[1]) {
    raw = problemMatch[1];
  } else {
    // Otherwise remove trailing /0, /1, /2 version segments & slashes
    raw = raw.replace(/\/+$/, "").replace(/\/[0-9]+$/, "").replace(/\/+$/, "");
    const segments = raw.split("/").filter(Boolean);
    raw = segments.at(-1) ?? raw;
  }

  return raw
    .trim()
    .replace(/\/+$/, "")
    .replace(/-(?:0|1)$/g, "") // handle rare slug-1 only if? wait: keep real digits like two-sum-2
    .replace(/[^a-z0-9-]/g, "");
}

/**
 * Clean slug extractor that never strips legitimate trailing digits inside hyphenated slugs
 * (like `coin-change-2`), while still stripping `/0`, `/1`, trailing slashes, queries, hashes.
 */
export function extractNormalizedSlug(input: string, platform: "LeetCode" | "GeeksforGeeks"): string {
  if (!input) return "";
  let raw = safeDecode(input.trim()).toLowerCase();
  raw = raw.split(/[?#]/)[0] ?? "";

  const problemMatch = raw.match(/\/problems?\/([^/]+)(?:\/|$)/i);
  if (problemMatch?.[1]) {
    raw = problemMatch[1];
  } else {
    raw = raw.replace(/\/+$/, "");
    if (platform === "GeeksforGeeks") {
      raw = raw.replace(/\/[0-9]+$/, "").replace(/\/+$/, "");
    }
    const segments = raw.split("/").filter(Boolean);
    raw = segments.at(-1) ?? raw;
  }

  const cleaned = raw.trim().replace(/[^a-z0-9-]/g, "");
  return platform === "LeetCode" ? cleaned.replace(/^\d+-/, "") : cleaned;
}

export function parseGfgTimestamp(rawDate: unknown): string | null {
  if (rawDate === undefined || rawDate === null) return null;
  const str = String(rawDate).trim();
  if (!str) return null;

  let parsed: Date;
  if (typeof rawDate === "number" || /^\d+$/.test(str)) {
    const numeric = Number(str);
    if (!Number.isFinite(numeric) || numeric <= 0) return null;
    parsed = new Date(numeric < 10_000_000_000 ? numeric * 1000 : numeric);
  } else {
    parsed = new Date(str);
  }

  if (Number.isNaN(parsed.getTime())) return null;
  return parsed.toISOString();
}

function isLikelyProblemRecord(value: unknown): value is Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const obj = value as Record<string, unknown>;
  return Boolean(
    (typeof obj.slug === "string" && obj.slug.trim()) ||
    (typeof obj.pname === "string" && obj.pname.trim()) ||
    (typeof obj.question === "string" && obj.question.trim()) ||
    (typeof obj.title === "string" && obj.title.trim()) ||
    (typeof obj.questionUrl === "string" && obj.questionUrl.trim()) ||
    (typeof obj.url === "string" && obj.url.trim()),
  );
}

/**
 * Recursively collects actual GFG solved problem records from nested difficulty groups
 * (`School`, `Basic`, `Easy`, `Medium`, `Hard`), arrays (including `solvedStats.<diff>.questions`),
 * and ID-keyed maps while ignoring scalar metadata objects (`count`, `total`, etc.).
 */
function collectProblemRecords(node: unknown, out: Record<string, unknown>[], depth = 0): void {
  if (!node || depth > 5) return;

  if (Array.isArray(node)) {
    for (const item of node) {
      collectProblemRecords(item, out, depth + 1);
    }
    return;
  }

  if (typeof node !== "object") return;
  const obj = node as Record<string, unknown>;

  if (isLikelyProblemRecord(obj)) {
    out.push(obj);
    return;
  }

  for (const [key, value] of Object.entries(obj)) {
    if (NON_PROBLEM_KEYS.has(key.toLowerCase())) continue;
    if (value && typeof value === "object") {
      collectProblemRecords(value, out, depth + 1);
    }
  }
}

/**
 * Robust, validated parser for GeeksforGeeks `user/problems/submissions/` responses.
 * Supports:
 * - Top-level `result`
 * - Nested `data.result`
 * - `solvedStats` (including nested `.questions` arrays)
 * - Direct array payloads
 * - Distinguishes valid empty results from unexpected/unrecognized response schemas.
 */
export function parseGfgSubmissionsResponse(json: unknown): GfgParseResult {
  if (!json || typeof json !== "object") {
    return { submissions: [], rawCount: 0, missingTimestamps: 0, schemaRecognized: false };
  }

  const root = json as Record<string, unknown>;
  if (typeof root.status === "string" && root.status !== "success") {
    throw new Error(
      typeof root.message === "string" && root.message.trim()
        ? root.message
        : "GeeksforGeeks could not find that profile.",
    );
  }

  const dataObj =
    root.data && typeof root.data === "object" && !Array.isArray(root.data)
      ? (root.data as Record<string, unknown>)
      : null;

  const hasResult = "result" in root && root.result !== undefined;
  const hasDataResult = Boolean(dataObj && "result" in dataObj && dataObj.result !== undefined);
  const hasSolvedStats = "solvedStats" in root && root.solvedStats !== undefined;
  const isDirectArray = Array.isArray(json);

  const schemaRecognized = hasResult || hasDataResult || hasSolvedStats || isDirectArray;
  if (!schemaRecognized) {
    return { submissions: [], rawCount: 0, missingTimestamps: 0, schemaRecognized: false };
  }

  const container = isDirectArray
    ? json
    : hasResult
      ? root.result
      : hasDataResult
        ? dataObj!.result
        : root.solvedStats;

  const rawRecords: Record<string, unknown>[] = [];
  collectProblemRecords(container, rawRecords);

  const deduped = new Map<string, NormalizedSubmission>();
  let missingTimestamps = 0;

  for (const item of rawRecords) {
    const rawSlug = typeof item.slug === "string" ? item.slug.trim() : "";
    const rawUrl =
      (typeof item.questionUrl === "string" && item.questionUrl.trim()) ||
      (typeof item.url === "string" && item.url.trim()) ||
      (rawSlug ? `https://www.geeksforgeeks.org/problems/${encodeURIComponent(rawSlug)}/1` : "");
    const title =
      (typeof item.pname === "string" && item.pname.trim()) ||
      (typeof item.question === "string" && item.question.trim()) ||
      (typeof item.title === "string" && item.title.trim()) ||
      rawSlug;
    const normalizedSlug = extractNormalizedSlug(rawSlug || rawUrl, "GeeksforGeeks");

    if (!title && !normalizedSlug) continue;
    if (!rawUrl && !normalizedSlug) continue;

    const solvedAt = parseGfgTimestamp(
      item.solvedAt ?? item.user_subtime ?? item.created_date ?? item.timestamp,
    );
    if (!solvedAt) missingTimestamps += 1;

    const finalUrl =
      rawUrl || `https://www.geeksforgeeks.org/problems/${encodeURIComponent(normalizedSlug)}/1`;
    const dedupeKey = normalizedSlug || normalizeQuestionTitle(title);

    const existing = deduped.get(dedupeKey);
    if (!existing) {
      deduped.set(dedupeKey, {
        title: title || normalizedSlug,
        slug: normalizedSlug,
        url: finalUrl,
        solved_at: solvedAt,
      });
    } else if (!existing.solved_at && solvedAt) {
      // Preserve earliest known timestamp if prior entry had none
      existing.solved_at = solvedAt;
    } else if (existing.solved_at && solvedAt && solvedAt < existing.solved_at) {
      existing.solved_at = solvedAt;
    }
  }

  return {
    submissions: [...deduped.values()],
    rawCount: rawRecords.length,
    missingTimestamps,
    schemaRecognized: true,
  };
}

/**
 * Matches platform submissions strictly against database questions on the SAME platform.
 * 1. Primary: exact normalized slug match.
 * 2. Fallback: unambiguous normalized title match (REJECTED if >1 submission OR >1 DB question shares the title).
 */
export function matchSubmissionsToQuestions<Q extends MatchableQuestion>(
  platform: "LeetCode" | "GeeksforGeeks",
  submissions: NormalizedSubmission[],
  questions: Q[],
): MatchResult<Q> {
  const bySlug = new Map<string, NormalizedSubmission>();
  const byTitle = new Map<string, NormalizedSubmission[]>();
  let resubmissionsCollapsed = 0;

  for (const sub of submissions) {
    const slug = extractNormalizedSlug(sub.slug || sub.url, platform);
    if (slug) {
      const existing = bySlug.get(slug);
      if (!existing) {
        bySlug.set(slug, { ...sub, slug });
      } else {
        // Collapse repeated successful submissions of the same question while preserving the earliest timestamp
        resubmissionsCollapsed += 1;
        existing.solved_at = pickEarliestTimestamp(existing.solved_at, sub.solved_at);
        if (!existing.title && sub.title) existing.title = sub.title;
      }
    }
    const titleKey = normalizeQuestionTitle(sub.title);
    if (titleKey) {
      const list = byTitle.get(titleKey) ?? [];
      list.push({ ...sub, slug });
      byTitle.set(titleKey, list);
    }
  }

  // Count how many DB questions share each normalized title on this platform
  const dbTitleCounts = new Map<string, number>();
  for (const q of questions) {
    const titleKey = normalizeQuestionTitle(q.title);
    if (titleKey) dbTitleCounts.set(titleKey, (dbTitleCounts.get(titleKey) ?? 0) + 1);
  }

  const matched: MatchResult<Q>["matched"] = [];
  const usedSlugs = new Set<string>();
  const usedTitles = new Set<string>();
  const ambiguousMatches: MatchResult<Q>["ambiguousMatches"] = [];

  for (const question of questions) {
    const slug = extractNormalizedSlug(question.url, platform);
    const slugHit = slug ? bySlug.get(slug) : undefined;
    if (slugHit) {
      matched.push({ question, submission: slugHit, matchedBy: "slug" });
      if (slug) usedSlugs.add(slug);
      const tKey = normalizeQuestionTitle(slugHit.title);
      if (tKey) usedTitles.add(tKey);
      continue;
    }

    const titleKey = normalizeQuestionTitle(question.title);
    if (!titleKey) continue;
    const titleHits = byTitle.get(titleKey);
    if (!titleHits || titleHits.length === 0) continue;

    // Distinguish genuine ambiguity (multiple distinct slugs / DB questions)
    // from harmless resubmissions of the exact same question sharing a title!
    const distinctHitSlugs = new Set(titleHits.map((h) => h.slug).filter(Boolean));
    if (distinctHitSlugs.size > 1 || (dbTitleCounts.get(titleKey) ?? 0) > 1) {
      ambiguousMatches.push({
        questionKey: question.problem_key,
        title: question.title,
        reason:
          distinctHitSlugs.size > 1
            ? "Multiple distinct upstream submissions share this normalized title."
            : "Multiple database questions share this normalized title.",
      });
      continue;
    }

    // Collapse resubmissions of this single question into one record with earliest reliable timestamp
    const collapsed = titleHits.reduce<NormalizedSubmission>((acc, item) => ({
      ...acc,
      solved_at: pickEarliestTimestamp(acc.solved_at, item.solved_at),
    }), { ...titleHits[0] });
    matched.push({ question, submission: collapsed, matchedBy: "title" });
    if (collapsed.slug) usedSlugs.add(collapsed.slug);
    usedTitles.add(titleKey);
  }

  const seenUnmatched = new Set<string>();
  const unmatchedSubmissions: NormalizedSubmission[] = [];
  for (const s of submissions) {
    const slug = extractNormalizedSlug(s.slug || s.url, platform);
    const tKey = normalizeQuestionTitle(s.title);
    if ((slug && usedSlugs.has(slug)) || (tKey && usedTitles.has(tKey))) continue;
    const dedupeKey = slug || tKey;
    if (!dedupeKey || seenUnmatched.has(dedupeKey)) continue;
    seenUnmatched.add(dedupeKey);
    unmatchedSubmissions.push(s);
  }

  return { matched, unmatchedSubmissions, ambiguousMatches, resubmissionsCollapsed };
}
