export type SemesterId = 2 | 3;
export type SemesterFilter = "All" | SemesterId;
export type TopicSortOrder = "oldest" | "latest";

export type TopicCatalogEntry = {
  /** Canonical topic name for the authoritative course sequence. */
  topic: string;
  semester: SemesterId;
  /**
   * Monotonic 1-based global teaching sequence index across Sem 2 (1..18) and Sem 3 (19..29).
   * Source: User's Google Drive course recordings (`25B1 DSA` = Sem 2, `25B1 Adv DSA` = Sem 3).
   */
  teachingOrder: number;
  /** Safe, explicit aliases only (exact normalized matching; never broad substring matching). */
  aliases: string[];
};

export const DEFAULT_SEMESTER_FILTER: SemesterFilter = "All";
export const DEFAULT_TOPIC_SORT: TopicSortOrder = "oldest";
export const SEMESTER_BOUNDARY_TOPIC = "Stacks";
export const TOPICS_FILTER_STORAGE_KEY = "track-dsa:topics-filters";

export type TopicPlatformFilter = "All" | "LeetCode" | "GeeksforGeeks";
export type TopicDifficultyFilter = "All" | "Easy" | "Medium" | "Hard";

export type TopicFilterState = {
  semester: SemesterFilter;
  sort: TopicSortOrder;
  platform: TopicPlatformFilter;
  difficulty: TopicDifficultyFilter;
  search: string;
};

export const DEFAULT_TOPIC_FILTERS: TopicFilterState = {
  semester: DEFAULT_SEMESTER_FILTER,
  sort: DEFAULT_TOPIC_SORT,
  platform: "All",
  difficulty: "All",
  search: "",
};

function parseSemesterParam(raw: string | null | undefined): SemesterFilter | null {
  if (!raw) return null;
  const v = raw.trim().toLowerCase();
  if (v === "all") return "All";
  if (v === "2" || v === "sem2" || v === "semester 2") return 2;
  if (v === "3" || v === "sem3" || v === "semester 3") return 3;
  return null;
}

function parseSortParam(raw: string | null | undefined): TopicSortOrder | null {
  if (!raw) return null;
  const v = raw.trim().toLowerCase();
  if (v === "oldest") return "oldest";
  if (v === "latest") return "latest";
  return null;
}

function parsePlatformParam(raw: string | null | undefined): TopicPlatformFilter | null {
  if (!raw) return null;
  const v = raw.trim().toLowerCase();
  if (v === "all") return "All";
  if (v === "leetcode") return "LeetCode";
  if (v === "geeksforgeeks" || v === "gfg") return "GeeksforGeeks";
  return null;
}

function parseDifficultyParam(raw: string | null | undefined): TopicDifficultyFilter | null {
  if (!raw) return null;
  const v = raw.trim().toLowerCase();
  if (v === "all") return "All";
  if (v === "easy") return "Easy";
  if (v === "medium") return "Medium";
  if (v === "hard") return "Hard";
  return null;
}

/**
 * Parses and validates all 5 Topics page selections from URL query parameters.
 * Invalid values are ignored and fall back gracefully to defaults.
 */
export function parseTopicFiltersFromParams(params: URLSearchParams): {
  filters: TopicFilterState;
  hasAnyParam: boolean;
} {
  const hasAnyParam =
    params.has("semester") ||
    params.has("sort") ||
    params.has("platform") ||
    params.has("difficulty") ||
    params.has("search");

  return {
    hasAnyParam,
    filters: {
      semester: parseSemesterParam(params.get("semester")) ?? DEFAULT_TOPIC_FILTERS.semester,
      sort: parseSortParam(params.get("sort")) ?? DEFAULT_TOPIC_FILTERS.sort,
      platform: parsePlatformParam(params.get("platform")) ?? DEFAULT_TOPIC_FILTERS.platform,
      difficulty: parseDifficultyParam(params.get("difficulty")) ?? DEFAULT_TOPIC_FILTERS.difficulty,
      search: params.get("search") ?? "",
    },
  };
}

/**
 * Parses persisted Topics page selections from localStorage JSON safely.
 */
export function parseTopicFiltersFromStorage(raw: string | null): TopicFilterState | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (!parsed || typeof parsed !== "object") return null;
    return {
      semester: parseSemesterParam(String(parsed.semester ?? "")) ?? DEFAULT_TOPIC_FILTERS.semester,
      sort: parseSortParam(String(parsed.sort ?? "")) ?? DEFAULT_TOPIC_FILTERS.sort,
      platform: parsePlatformParam(String(parsed.platform ?? "")) ?? DEFAULT_TOPIC_FILTERS.platform,
      difficulty: parseDifficultyParam(String(parsed.difficulty ?? "")) ?? DEFAULT_TOPIC_FILTERS.difficulty,
      search: typeof parsed.search === "string" ? parsed.search : "",
    };
  } catch {
    return null;
  }
}

/**
 * Writes all 5 Topics filter selections into URLSearchParams in a stable, readable format:
 * `?semester=3&sort=latest&platform=leetcode&difficulty=medium&search=trees`
 */
export function writeTopicFiltersToParams(
  baseParams: URLSearchParams,
  filters: TopicFilterState,
): URLSearchParams {
  const params = new URLSearchParams(baseParams);
  params.set("semester", filters.semester === "All" ? "all" : String(filters.semester));
  params.set("sort", filters.sort);
  params.set("platform", filters.platform === "All" ? "all" : filters.platform.toLowerCase());
  params.set("difficulty", filters.difficulty === "All" ? "all" : filters.difficulty.toLowerCase());
  if (filters.search.trim()) {
    params.set("search", filters.search);
  } else {
    params.delete("search");
  }
  return params;
}

/**
 * Authoritative teaching sequence derived from the user's Google Drive folders:
 * - Semester 2 (`25B1 DSA`): classes 0–64 (orders 1–18, ending with Linked List)
 * - Semester 3 (`25B1 Adv DSA`): classes 1–64 (orders 19–29, starting with Stacks, ending with Graphs)
 */
export const TOPIC_CATALOG: TopicCatalogEntry[] = [
  // --- Semester 2: 25B1 DSA ---
  {
    topic: "Introduction / Algorithms / Time Complexity",
    semester: 2,
    teachingOrder: 1,
    aliases: ["intro", "introduction", "algorithms", "time complexity", "intro / algorithms / time complexity", "introduction and time complexity"],
  },
  {
    topic: "Functions and C-to-C++ Basics",
    semester: 2,
    teachingOrder: 2,
    aliases: ["functions", "c-to-c++", "c to c++", "c++ basics", "functions and c++ basics", "functions & c-to-c++ basics"],
  },
  {
    topic: "Loops",
    semester: 2,
    teachingOrder: 3,
    aliases: ["loop", "loops"],
  },
  {
    topic: "Arrays",
    semester: 2,
    teachingOrder: 4,
    aliases: ["array", "arrays", "array basics"],
  },
  {
    topic: "2D Matrices",
    semester: 2,
    teachingOrder: 5,
    aliases: ["2d matrix", "2d matrices", "2d array", "2d arrays", "matrix", "matrices"],
  },
  {
    topic: "Strings",
    semester: 2,
    teachingOrder: 6,
    aliases: ["string", "strings"],
  },
  {
    topic: "Carry Forward",
    semester: 2,
    teachingOrder: 7,
    aliases: ["carry forward", "carry-forward"],
  },
  {
    topic: "Prefix Sum",
    semester: 2,
    teachingOrder: 8,
    aliases: ["prefix sum", "prefix sums", "prefix-sum"],
  },
  {
    topic: "Subarrays",
    semester: 2,
    teachingOrder: 9,
    aliases: ["subarray", "subarrays", "sub array", "sub arrays"],
  },
  {
    topic: "Bit Manipulations",
    semester: 2,
    teachingOrder: 10,
    aliases: ["bit manipulation", "bit manipulations", "bitmask", "bitmasking"],
  },
  {
    topic: "Modular Arithmetic",
    semester: 2,
    teachingOrder: 11,
    aliases: ["modular arithmetic", "modulo arithmetic"],
  },
  {
    topic: "Mathematics / Prime Numbers",
    semester: 2,
    teachingOrder: 12,
    aliases: ["maths", "math", "mathematics", "primes", "prime numbers", "mathematics / primes", "maths / primes", "maths / prime numbers"],
  },
  {
    topic: "Hashing",
    semester: 2,
    teachingOrder: 13,
    aliases: ["hash", "hashing", "hash map", "hashmap", "hash table", "hash tables"],
  },
  {
    topic: "Recursion",
    semester: 2,
    teachingOrder: 14,
    aliases: ["recursion"],
  },
  {
    topic: "Sorting",
    semester: 2,
    teachingOrder: 15,
    aliases: ["sort", "sorting"],
  },
  {
    topic: "Searching",
    semester: 2,
    teachingOrder: 16,
    aliases: ["search", "searching", "binary search"],
  },
  {
    topic: "Two Pointers",
    semester: 2,
    teachingOrder: 17,
    aliases: ["two pointer", "two pointers", "2 pointer", "2 pointers"],
  },
  {
    topic: "Linked List",
    semester: 2,
    teachingOrder: 18,
    aliases: ["linked list", "linked lists", "linkedlist", "linked-list"],
  },

  // --- Semester 3: 25B1 Adv DSA ---
  {
    topic: "Stacks",
    semester: 3,
    teachingOrder: 19,
    aliases: ["stack", "stacks"],
  },
  {
    topic: "Queues",
    semester: 3,
    teachingOrder: 20,
    aliases: ["queue", "queues"],
  },
  {
    topic: "Deque",
    semester: 3,
    teachingOrder: 21,
    aliases: ["deque", "deques", "double ended queue", "double-ended queue"],
  },
  {
    topic: "Trees",
    semester: 3,
    teachingOrder: 22,
    aliases: ["tree", "trees", "binary tree", "binary trees"],
  },
  {
    topic: "Binary Search Trees (BST)",
    semester: 3,
    teachingOrder: 23,
    aliases: ["bst", "binary search tree", "binary search trees", "binary search trees (bst)"],
  },
  {
    topic: "Tries",
    semester: 3,
    teachingOrder: 24,
    aliases: ["trie", "tries"],
  },
  {
    topic: "Heaps",
    semester: 3,
    teachingOrder: 25,
    aliases: ["heap", "heaps", "priority queue", "priority queues"],
  },
  {
    topic: "Greedy",
    semester: 3,
    teachingOrder: 26,
    aliases: ["greedy", "greedy algorithms"],
  },
  {
    topic: "Backtracking",
    semester: 3,
    teachingOrder: 27,
    aliases: ["backtrack", "backtracking"],
  },
  {
    topic: "Dynamic Programming",
    semester: 3,
    teachingOrder: 28,
    aliases: ["dp", "dynamic programming"],
  },
  {
    topic: "Graphs",
    semester: 3,
    teachingOrder: 29,
    aliases: ["graph", "graphs"],
  },
];

function normalizeTopicKey(name: string): string {
  return name.trim().replace(/\s+/g, " ").toLowerCase();
}

const ALIAS_MAP = new Map<string, TopicCatalogEntry>();
for (const entry of TOPIC_CATALOG) {
  ALIAS_MAP.set(normalizeTopicKey(entry.topic), entry);
  for (const alias of entry.aliases) {
    ALIAS_MAP.set(normalizeTopicKey(alias), entry);
  }
}

/**
 * Looks up a topic in the authoritative catalog using exact normalized matching
 * on canonical topic name or safe aliases. Never uses broad substring matching.
 * Returns null if the topic is unclassified.
 */
export function classifyTopic(
  topicName: string,
  catalog: TopicCatalogEntry[] = TOPIC_CATALOG,
): TopicCatalogEntry | null {
  const key = normalizeTopicKey(topicName);
  if (catalog === TOPIC_CATALOG) {
    return ALIAS_MAP.get(key) ?? null;
  }
  for (const entry of catalog) {
    if (normalizeTopicKey(entry.topic) === key) return entry;
    if (entry.aliases.some((alias) => normalizeTopicKey(alias) === key)) return entry;
  }
  return null;
}

/**
 * Filters and sorts topic groups strictly using explicit semester & teaching-order metadata.
 * - `semester === 2`: only Semester 2 topics.
 * - `semester === 3`: only Semester 3 topics.
 * - `semester === "All"`: all classified Sem 2 + Sem 3 topics in combined teaching order,
 *   with unclassified topics returned separately in `unassigned`.
 * - Deduplicates repeated canonical topics if two inputs share the exact same canonical mapping.
 */
export function filterAndSortTopicGroups<T extends { topic: string }>(
  groups: T[],
  semester: SemesterFilter,
  sortOrder: TopicSortOrder,
  catalog: TopicCatalogEntry[] = TOPIC_CATALOG,
): {
  classified: (T & { canonicalTopic: string; semester: SemesterId; teachingOrder: number })[];
  unassigned: T[];
} {
  const classified: (T & { canonicalTopic: string; semester: SemesterId; teachingOrder: number })[] = [];
  const unassigned: T[] = [];
  const seenCanonical = new Set<string>();
  const seenUnassigned = new Set<string>();

  for (const group of groups) {
    const entry = classifyTopic(group.topic, catalog);
    if (!entry) {
      const key = normalizeTopicKey(group.topic);
      if (!seenUnassigned.has(key)) {
        seenUnassigned.add(key);
        unassigned.push(group);
      }
      continue;
    }

    if (semester !== "All" && entry.semester !== semester) {
      continue;
    }

    const canonicalKey = normalizeTopicKey(entry.topic);
    if (seenCanonical.has(canonicalKey)) {
      continue;
    }
    seenCanonical.add(canonicalKey);

    classified.push({
      ...group,
      canonicalTopic: entry.topic,
      semester: entry.semester,
      teachingOrder: entry.teachingOrder,
    });
  }

  classified.sort((a, b) =>
    sortOrder === "oldest"
      ? a.teachingOrder - b.teachingOrder
      : b.teachingOrder - a.teachingOrder,
  );

  // Unassigned topics are only visible when Semester = "All"
  return {
    classified,
    unassigned: semester === "All" ? unassigned : [],
  };
}

export type SemesterProgressSummary = {
  semester: SemesterFilter;
  topicCount: number;
  totalQuestions: number;
  solvedQuestions: number;
  completionPct: number;
};

/**
 * Computes progress across distinct questions for the selected semester filter
 * ("All", 2, or 3). Independent of platform, difficulty, and search filters.
 */
export function computeSemesterProgress(
  questions: { problem_key: string; topic: string; solved: boolean }[],
  semester: SemesterFilter,
  catalog: TopicCatalogEntry[] = TOPIC_CATALOG,
): SemesterProgressSummary {
  const seenKeys = new Set<string>();
  const topicKeys = new Set<string>();
  let totalQuestions = 0;
  let solvedQuestions = 0;

  for (const q of questions) {
    if (seenKeys.has(q.problem_key)) continue;
    const entry = classifyTopic(q.topic, catalog);
    if (semester !== "All") {
      if (!entry || entry.semester !== semester) continue;
      topicKeys.add(normalizeTopicKey(entry.topic));
    } else {
      topicKeys.add(entry ? normalizeTopicKey(entry.topic) : normalizeTopicKey(q.topic));
    }
    seenKeys.add(q.problem_key);
    totalQuestions += 1;
    if (q.solved) solvedQuestions += 1;
  }

  const completionPct =
    totalQuestions > 0 ? Math.min(100, Math.round((solvedQuestions / totalQuestions) * 100)) : 0;

  return {
    semester,
    topicCount: topicKeys.size,
    totalQuestions,
    solvedQuestions,
    completionPct,
  };
}

export type TopicCardStats = {
  total: number;
  solved: number;
  remaining: number;
  /** Whole-number percentage (0..100). */
  completionPct: number;
  /**
   * True ONLY when total > 0 and EVERY unique question is solved.
   * Never true solely because a near-complete fraction rounded to 100%.
   */
  isCompleted: boolean;
  /** Exact required status-row format: `17 solved · 42 remaining · 29% complete` */
  statusLabel: string;
};

/**
 * Computes deduplicated completion stats for a single topic's complete question bank.
 * Independent of active Platform and Difficulty filters.
 */
export function computeTopicCardStats(
  questions: { problem_key: string; solved: boolean }[],
): TopicCardStats {
  const seenKeys = new Set<string>();
  let total = 0;
  let solved = 0;

  for (const q of questions) {
    if (seenKeys.has(q.problem_key)) continue;
    seenKeys.add(q.problem_key);
    total += 1;
    if (q.solved) solved += 1;
  }

  const remaining = Math.max(0, total - solved);
  const completionPct = total > 0 ? Math.min(100, Math.round((solved / total) * 100)) : 0;
  const isCompleted = total > 0 && solved >= total;
  const statusLabel = `${solved} solved · ${remaining} remaining · ${completionPct}% complete`;

  return {
    total,
    solved,
    remaining,
    completionPct,
    isCompleted,
    statusLabel,
  };
}
