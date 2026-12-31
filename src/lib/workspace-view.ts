export type WorkspaceView =
  | "overview"
  | "questions"
  | "topics"
  | "leaderboard"
  | "profile";

export type SkeletonVariant = WorkspaceView | "pending";

const VALID_VIEWS = new Set<WorkspaceView>([
  "overview",
  "questions",
  "topics",
  "leaderboard",
  "profile",
]);

/**
 * Strictly parses a `?view=` query parameter into a valid WorkspaceView.
 * Unknown or missing values safely default to `"overview"`.
 */
export function parseWorkspaceView(raw: string | null | undefined): WorkspaceView {
  if (!raw) return "overview";
  const normalized = raw.trim().toLowerCase() as WorkspaceView;
  return VALID_VIEWS.has(normalized) ? normalized : "overview";
}

/**
 * Maps a resolved destination view (or pre-hydration `"pending"` state)
 * to its dedicated loading skeleton variant so non-Overview routes never
 * fall back to the Overview skeleton.
 */
export function resolveSkeletonVariant(
  view: WorkspaceView | "pending" | null | undefined,
): SkeletonVariant {
  if (!view || view === "pending") return "pending";
  return VALID_VIEWS.has(view) ? view : "pending";
}

/**
 * Resolves the skeleton variant from a URL query string (e.g. `"?view=leaderboard"`).
 */
export function skeletonVariantFromSearch(search: string | null | undefined): SkeletonVariant {
  if (!search) return "overview";
  const params = new URLSearchParams(search);
  return resolveSkeletonVariant(parseWorkspaceView(params.get("view")));
}
