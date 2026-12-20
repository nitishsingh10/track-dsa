/**
 * Idempotent Overall Points Recalculation Script (1/3/5 scoring rules).
 *
 * Compares old vs new overall totals per candidate using actual question difficulties
 * from `public.problems`, flags any solved questions with missing difficulty (excludes
 * them from scoring rather than guessing), and updates `public.solved_problems`
 * safely without duplicating points or altering original `solved_at` timestamps.
 *
 * Usage:
 *   DATABASE_URL="postgres://..." node scripts/recalculate-overall-points.mjs [--dry-run]
 */
import { neon } from "@neondatabase/serverless";

const OLD_WEIGHTS = { Easy: 10, Medium: 20, Hard: 40 };
const NEW_WEIGHTS = { Easy: 1, Medium: 3, Hard: 5 };

async function main() {
  const dryRun = process.argv.includes("--dry-run");
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    console.error("DATABASE_URL environment variable is required.");
    process.exit(1);
  }

  const sql = neon(connectionString);

  console.log(`Mode: ${dryRun ? "DRY RUN (no DB writes)" : "APPLY"}`);

  const rows = await sql`
    select
      u.id as user_id,
      u.display_name,
      s.problem_key,
      s.solved_at,
      s.duplicate_of_problem_key,
      p.difficulty,
      p.canonical_key
    from public.solved_problems s
    join public.app_users u on u.id = s.user_id
    left join public.problems p on p.problem_key = s.problem_key
    where s.source in ('leetcode', 'geeksforgeeks')
    order by u.display_name asc, s.solved_at asc nulls last
  `;

  const byUser = new Map();
  const missingDifficulty = [];
  let duplicatesSkipped = 0;

  for (const row of rows) {
    const entry = byUser.get(row.user_id) ?? {
      display_name: row.display_name,
      easy: 0,
      medium: 0,
      hard: 0,
      missing: 0,
      oldDifficultyPts: 0,
      newOverallPts: 0,
    };

    if (row.duplicate_of_problem_key) {
      duplicatesSkipped += 1;
      byUser.set(row.user_id, entry);
      continue;
    }

    if (row.difficulty === "Easy" || row.difficulty === "Medium" || row.difficulty === "Hard") {
      entry[row.difficulty.toLowerCase()] += 1;
      entry.oldDifficultyPts += OLD_WEIGHTS[row.difficulty];
      entry.newOverallPts += NEW_WEIGHTS[row.difficulty];
    } else {
      entry.missing += 1;
      missingDifficulty.push({ user_id: row.user_id, problem_key: row.problem_key, difficulty: row.difficulty });
    }

    byUser.set(row.user_id, entry);
  }

  console.log("\nCandidate Overall Points Comparison (difficulty-based portion):");
  console.log("------------------------------------------------------------------");
  for (const [, stats] of byUser.entries()) {
    console.log(
      `${stats.display_name.padEnd(24)} E:${stats.easy} M:${stats.medium} H:${stats.hard} Missing:${stats.missing} | Old(10/20/40): ${stats.oldDifficultyPts} -> New(1/3/5): ${stats.newOverallPts}`,
    );
  }

  console.log(`\nCross-platform duplicates skipped: ${duplicatesSkipped}`);
  console.log(`Questions flagged with missing difficulty: ${missingDifficulty.length}`);
  if (missingDifficulty.length > 0) {
    console.log("Flagged rows (excluded from scoring until difficulty verified):");
    for (const item of missingDifficulty.slice(0, 25)) {
      console.log(`  - ${item.user_id} / ${item.problem_key} (difficulty=${item.difficulty})`);
    }
  }

  if (!dryRun) {
    await sql`
      update public.solved_problems s
      set
        first_solved_date = coalesce(s.first_solved_date, (s.solved_at at time zone 'Asia/Kolkata')::date),
        difficulty_snapshot = case
          when p.difficulty in ('Easy', 'Medium', 'Hard') then p.difficulty
          else null
        end,
        difficulty_missing = case
          when p.difficulty in ('Easy', 'Medium', 'Hard') then false
          else true
        end,
        overall_points_awarded = case
          when s.duplicate_of_problem_key is not null then 0
          when p.difficulty = 'Easy' then 1
          when p.difficulty = 'Medium' then 3
          when p.difficulty = 'Hard' then 5
          else 0
        end,
        workload_points = case
          when s.duplicate_of_problem_key is not null then 0
          when p.difficulty = 'Easy' then 1
          when p.difficulty = 'Medium' then 3
          when p.difficulty = 'Hard' then 5
          else 0
        end,
        canonical_key = coalesce(s.canonical_key, p.canonical_key)
      from public.problems p
      where p.problem_key = s.problem_key
    `;
    console.log("\nMigration applied idempotently. Original solved_at timestamps preserved.");
  }
}

main().catch((error) => {
  console.error("Recalculation failed:", error);
  process.exit(1);
});
