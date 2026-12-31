/**
 * Safe, idempotent M3 migration runner using the existing @neondatabase/serverless driver.
 * Executes each SQL statement individually so it works cleanly over Neon HTTP without
 * requiring `psql` or relying on multi-statement query support.
 *
 * Usage (run by the database owner with the existing production DATABASE_URL):
 *   DATABASE_URL="postgres://..." node scripts/apply-m3-migration.mjs --check
 *   DATABASE_URL="postgres://..." node scripts/apply-m3-migration.mjs
 */
import { neon } from "@neondatabase/serverless";

const REQUIRED_TABLES = [
  "daily_targets",
  "daily_target_changes",
  "monthly_goals",
  "refresh_runs",
  "weekly_results",
];

const REQUIRED_SOLVED_COLUMNS = [
  "first_solved_date",
  "difficulty_snapshot",
  "overall_points_awarded",
  "workload_points",
  "canonical_key",
  "duplicate_of_problem_key",
  "difficulty_missing",
  "created_at",
];

const REQUIRED_MONTHLY_GOAL_COLUMNS = [
  "user_id",
  "month_key",
  "target_questions",
  "created_at",
  "updated_at",
];

async function inspectSchema(sql) {
  const [tableRows, colRows, monthlyColRows, problemColRows] = await Promise.all([
    sql`
      select table_name
      from information_schema.tables
      where table_schema = 'public'
        and table_name = any(${REQUIRED_TABLES})
    `,
    sql`
      select column_name
      from information_schema.columns
      where table_schema = 'public'
        and table_name = 'solved_problems'
        and column_name = any(${REQUIRED_SOLVED_COLUMNS})
    `,
    sql`
      select column_name
      from information_schema.columns
      where table_schema = 'public'
        and table_name = 'monthly_goals'
        and column_name = any(${REQUIRED_MONTHLY_GOAL_COLUMNS})
    `,
    sql`
      select column_name
      from information_schema.columns
      where table_schema = 'public'
        and table_name = 'problems'
        and column_name = 'canonical_key'
    `,
  ]);

  const existingTables = new Set(tableRows.map((r) => r.table_name));
  const existingCols = new Set(colRows.map((r) => r.column_name));
  const existingMonthlyCols = new Set(monthlyColRows.map((r) => r.column_name));
  const hasCanonicalOnProblems = problemColRows.length > 0;

  return {
    missingTables: REQUIRED_TABLES.filter((t) => !existingTables.has(t)),
    missingSolvedColumns: REQUIRED_SOLVED_COLUMNS.filter((c) => !existingCols.has(c)),
    missingMonthlyGoalColumns: existingTables.has("monthly_goals")
      ? REQUIRED_MONTHLY_GOAL_COLUMNS.filter((c) => !existingMonthlyCols.has(c))
      : [],
    hasCanonicalOnProblems,
  };
}

async function main() {
  const checkOnly = process.argv.includes("--check");
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    console.error("DATABASE_URL environment variable is required.");
    process.exit(1);
  }

  const sql = neon(connectionString);

  // Read-only verification first (never prints connection string or secrets)
  const versionRows = await sql`select version() as v`;
  const isPostgres = String(versionRows[0]?.v ?? "").toLowerCase().includes("postgresql");
  if (!isPostgres) {
    throw new Error("Connected database did not identify as PostgreSQL.");
  }
  console.log("Connected to PostgreSQL successfully.");

  const before = await inspectSchema(sql);
  console.log("Pre-migration status:");
  console.log(`  Missing tables: ${before.missingTables.length ? before.missingTables.join(", ") : "none"}`);
  console.log(`  Missing solved_problems columns: ${before.missingSolvedColumns.length ? before.missingSolvedColumns.join(", ") : "none"}`);
  console.log(`  Missing monthly_goals columns: ${before.missingMonthlyGoalColumns.length ? before.missingMonthlyGoalColumns.join(", ") : "none"}`);
  console.log(`  problems.canonical_key present: ${before.hasCanonicalOnProblems}`);

  if (checkOnly) {
    console.log("Check-only mode complete (no writes performed).");
    return;
  }

  console.log("\nApplying idempotent M3 schema changes...");

  await sql`create extension if not exists pgcrypto`;

  await sql`
    alter table public.problems
      add column if not exists canonical_key text
  `;
  await sql`
    create index if not exists problems_canonical_key_idx
      on public.problems (canonical_key)
      where canonical_key is not null
  `;

  await sql`
    alter table public.solved_problems
      add column if not exists first_solved_date date,
      add column if not exists difficulty_snapshot text,
      add column if not exists overall_points_awarded integer not null default 0,
      add column if not exists workload_points integer not null default 0,
      add column if not exists canonical_key text,
      add column if not exists duplicate_of_problem_key text,
      add column if not exists difficulty_missing boolean not null default false,
      add column if not exists created_at timestamptz not null default now()
  `;

  await sql`
    update public.solved_problems
    set first_solved_date = (solved_at at time zone 'Asia/Kolkata')::date
    where solved_at is not null
      and first_solved_date is null
  `;

  await sql`
    create unique index if not exists solved_problems_user_canonical_unique_idx
      on public.solved_problems (user_id, canonical_key)
      where canonical_key is not null and duplicate_of_problem_key is null
  `;
  await sql`
    create index if not exists solved_problems_user_first_date_idx
      on public.solved_problems (user_id, first_solved_date desc)
  `;

  await sql`
    create table if not exists public.daily_targets (
      user_id uuid not null references public.app_users (id) on delete cascade,
      effective_date date not null,
      target_points integer not null check (target_points > 0),
      created_at timestamptz not null default now(),
      updated_at timestamptz not null default now(),
      primary key (user_id, effective_date)
    )
  `;
  await sql`
    create index if not exists daily_targets_user_effective_idx
      on public.daily_targets (user_id, effective_date desc)
  `;

  await sql`
    create table if not exists public.daily_target_changes (
      id bigserial primary key,
      user_id uuid not null references public.app_users (id) on delete cascade,
      effective_date date not null,
      previous_target_points integer,
      new_target_points integer not null check (new_target_points > 0),
      saved_at timestamptz not null default now()
    )
  `;
  await sql`
    create index if not exists daily_target_changes_user_saved_idx
      on public.daily_target_changes (user_id, saved_at desc)
  `;

  await sql`
    create table if not exists public.monthly_goals (
      user_id uuid not null references public.app_users (id) on delete cascade,
      month_key text not null check (month_key ~ '^\\d{4}-\\d{2}$'),
      target_questions integer not null check (target_questions > 0),
      created_at timestamptz not null default now(),
      updated_at timestamptz not null default now(),
      primary key (user_id, month_key)
    )
  `;
  await sql`
    create index if not exists monthly_goals_user_month_idx
      on public.monthly_goals (user_id, month_key desc)
  `;

  await sql`
    create table if not exists public.refresh_runs (
      id uuid primary key default gen_random_uuid(),
      trigger_source text not null default 'cron' check (trigger_source in ('cron', 'manual')),
      started_at timestamptz not null default now(),
      completed_at timestamptz,
      status text not null check (status in ('running', 'success', 'partial_failure', 'failed', 'skipped_overlap')),
      users_processed integer not null default 0,
      leetcode_accounts integer not null default 0,
      leetcode_scanned integer not null default 0,
      leetcode_matched integer not null default 0,
      leetcode_failed integer not null default 0,
      gfg_accounts integer not null default 0,
      gfg_scanned integer not null default 0,
      gfg_matched integer not null default 0,
      gfg_failed integer not null default 0,
      error_summary text
    )
  `;
  await sql`
    create unique index if not exists refresh_runs_single_running_idx
      on public.refresh_runs (status)
      where status = 'running'
  `;
  await sql`
    create index if not exists refresh_runs_started_at_idx
      on public.refresh_runs (started_at desc)
  `;

  await sql`
    create table if not exists public.weekly_results (
      week_start date not null,
      week_end date not null,
      user_id uuid not null references public.app_users (id) on delete cascade,
      weekly_points integer not null check (weekly_points between 0 and 7),
      completed_days integer not null check (completed_days between 0 and 7),
      evaluated_days integer not null check (evaluated_days between 0 and 7),
      missed_days integer not null check (missed_days between 0 and 7),
      missed_actual_workload integer not null default 0,
      missed_target_workload integer not null default 0,
      missed_completion_pct numeric(7,2),
      rank integer not null check (rank >= 1),
      has_consequence boolean not null default false,
      sync_incomplete boolean not null default false,
      is_finalized boolean not null default false,
      daily_breakdown jsonb not null default '[]'::jsonb,
      computed_at timestamptz not null default now(),
      primary key (week_start, user_id)
    )
  `;
  await sql`
    create index if not exists weekly_results_week_rank_idx
      on public.weekly_results (week_start desc, rank asc)
  `;

  const after = await inspectSchema(sql);
  console.log("\nPost-migration verification:");
  console.log(`  Missing tables: ${after.missingTables.length ? after.missingTables.join(", ") : "none"}`);
  console.log(`  Missing solved_problems columns: ${after.missingSolvedColumns.length ? after.missingSolvedColumns.join(", ") : "none"}`);
  console.log(`  Missing monthly_goals columns: ${after.missingMonthlyGoalColumns.length ? after.missingMonthlyGoalColumns.join(", ") : "none"}`);
  console.log(`  problems.canonical_key present: ${after.hasCanonicalOnProblems}`);

  if (
    after.missingTables.length ||
    after.missingSolvedColumns.length ||
    after.missingMonthlyGoalColumns.length ||
    !after.hasCanonicalOnProblems
  ) {
    throw new Error("Schema verification failed: some required M3 objects are still missing.");
  }

  console.log("\nM3 schema migration verified successfully.");
  console.log("Note: Overall points recalculation is a separate step. Run:");
  console.log("  node scripts/recalculate-overall-points.mjs --dry-run");
}

main().catch((error) => {
  console.error("Migration failed:", error instanceof Error ? error.message : String(error));
  process.exit(1);
});
