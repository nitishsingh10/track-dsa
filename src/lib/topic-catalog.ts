export type SemesterId = 2 | 3;
export type TopicSortOrder = "latest" | "oldest";

export type TopicCatalogEntry = {
  /** Exact topic name as stored in the application / Google Sheet. */
  topic: string;
  semester: SemesterId;
  /** Monotonic 1-based teaching sequence index (1 = earliest taught). */
  teachingOrder: number;
};

export const DEFAULT_SEMESTER: SemesterId = 3;
export const DEFAULT_TOPIC_SORT: TopicSortOrder = "latest";
export const SEMESTER_BOUNDARY_TOPIC = "Stacks";

/**
 * Authoritative topic-to-semester & teaching-order catalog.
 *
 * IMPORTANT: The production Google Sheet (GOOGLE_SHEET_ID in .env.example) is private
 * (HTTP 401 without the owner's Google OAuth token / service account), and no topic
 * teaching sequence exists in this repository. Per project rules, NO topic semester or
 * teaching order is guessed here.
 *
 * To populate:
 *   1. Export the ordered unique topic list from the authoritative Google Sheet
 *      (in exact teaching sequence, top to bottom).
 *   2. Feed it to `deriveSemesterCatalogFromOrderedTopics(orderedTopics)` or list
 *      entries directly below with `Stacks` as the exact start of Semester 3.
 *
 * Any topic absent from this catalog is treated as **unassigned**, reported separately,
 * and excluded from both Semester 2 and Semester 3 until explicitly classified.
 */
export const TOPIC_CATALOG: TopicCatalogEntry[] = [];

function normalizeTopicKey(name: string): string {
  return name.trim().replace(/\s+/g, " ").toLowerCase();
}

/**
 * Derives an explicit semester catalog from an authoritative ordered list of topics.
 * - Every topic strictly BEFORE `boundaryTopic` (default: "Stacks") -> Semester 2.
 * - `boundaryTopic` ("Stacks") and every subsequent topic -> Semester 3.
 * - Deduplicates repeated topic names using their FIRST appearance in teaching order.
 * - Throws if the boundary topic is not present in the list (never guesses a boundary).
 */
export function deriveSemesterCatalogFromOrderedTopics(
  orderedTopics: string[],
  boundaryTopic: string = SEMESTER_BOUNDARY_TOPIC,
): TopicCatalogEntry[] {
  const seen = new Set<string>();
  const uniqueOrdered: string[] = [];

  for (const raw of orderedTopics) {
    const cleaned = raw.trim().replace(/\s+/g, " ");
    if (!cleaned) continue;
    const key = normalizeTopicKey(cleaned);
    if (seen.has(key)) continue;
    seen.add(key);
    uniqueOrdered.push(cleaned);
  }

  const boundaryKey = normalizeTopicKey(boundaryTopic);
  const boundaryIdx = uniqueOrdered.findIndex((t) => normalizeTopicKey(t) === boundaryKey);
  if (boundaryIdx === -1) {
    throw new Error(
      `Boundary topic "${boundaryTopic}" was not found in the authoritative teaching sequence.`,
    );
  }

  return uniqueOrdered.map((topic, index) => ({
    topic,
    semester: index < boundaryIdx ? 2 : 3,
    teachingOrder: index + 1,
  }));
}

/**
 * Looks up a topic in the given catalog by normalized name.
 * Returns null if the topic is unassigned (never guesses).
 */
export function classifyTopic(
  topicName: string,
  catalog: TopicCatalogEntry[] = TOPIC_CATALOG,
): TopicCatalogEntry | null {
  const key = normalizeTopicKey(topicName);
  return catalog.find((entry) => normalizeTopicKey(entry.topic) === key) ?? null;
}

/**
 * Splits grouped topics into:
 * - `groups`: ONLY topics explicitly belonging to `semester`, sorted by `teachingOrder`
 *   ("oldest" = ascending, "latest" = descending).
 * - `unassignedTopics`: topic names not present in `catalog` (excluded from Sem 2 & 3).
 */
export function filterAndSortTopicGroups<T extends { topic: string }>(
  groups: T[],
  semester: SemesterId,
  sortOrder: TopicSortOrder,
  catalog: TopicCatalogEntry[] = TOPIC_CATALOG,
): {
  groups: (T & { semester: SemesterId; teachingOrder: number })[];
  unassignedTopics: string[];
} {
  const matched: (T & { semester: SemesterId; teachingOrder: number })[] = [];
  const unassignedTopics: string[] = [];
  const seenUnassigned = new Set<string>();

  for (const group of groups) {
    const entry = classifyTopic(group.topic, catalog);
    if (!entry) {
      const key = normalizeTopicKey(group.topic);
      if (!seenUnassigned.has(key)) {
        seenUnassigned.add(key);
        unassignedTopics.push(group.topic);
      }
      continue;
    }
    if (entry.semester === semester) {
      matched.push({
        ...group,
        semester: entry.semester,
        teachingOrder: entry.teachingOrder,
      });
    }
  }

  matched.sort((a, b) =>
    sortOrder === "oldest"
      ? a.teachingOrder - b.teachingOrder
      : b.teachingOrder - a.teachingOrder,
  );

  return { groups: matched, unassignedTopics };
}

export type SemesterProgressSummary = {
  semester: SemesterId;
  topicCount: number;
  totalQuestions: number;
  solvedQuestions: number;
  completionPct: number;
};

/**
 * Computes semester-level progress across ALL distinct questions belonging to `semester`.
 * Intentionally independent of platform, difficulty, and search filters.
 */
export function computeSemesterProgress(
  questions: { problem_key: string; topic: string; solved: boolean }[],
  semester: SemesterId,
  catalog: TopicCatalogEntry[] = TOPIC_CATALOG,
): SemesterProgressSummary {
  const seenKeys = new Set<string>();
  const topicKeys = new Set<string>();
  let totalQuestions = 0;
  let solvedQuestions = 0;

  for (const q of questions) {
    if (seenKeys.has(q.problem_key)) continue;
    const entry = classifyTopic(q.topic, catalog);
    if (!entry || entry.semester !== semester) continue;
    seenKeys.add(q.problem_key);
    topicKeys.add(normalizeTopicKey(entry.topic));
    totalQuestions += 1;
    if (q.solved) solvedQuestions += 1;
  }

  const completionPct =
    totalQuestions > 0 ? Math.round((solvedQuestions / totalQuestions) * 100) : 0;

  return {
    semester,
    topicCount: topicKeys.size,
    totalQuestions,
    solvedQuestions,
    completionPct,
  };
}
