# M3 Database Migration Guide (For Repository / Neon Owner)

These steps are idempotent and **reuse the existing production Neon PostgreSQL database** connected to Vercel. Do not create a new Neon project or database.

## 1. Check current production schema (read-only)

Using the existing `DATABASE_URL` from Vercel (e.g. pulled into an ignored `.env.production.local`):

```bash
node --env-file=.env.production.local scripts/apply-m3-migration.mjs --check
```

## 2. Apply the M3 schema migration

Option A — Node runner (uses the existing `@neondatabase/serverless` driver, executes one statement at a time):

```bash
node --env-file=.env.production.local scripts/apply-m3-migration.mjs
```

Option B — Paste `neon/migrations/001_m3_accountability_and_scoring.sql` directly into the **Neon SQL Editor** for the production `track-dsa` database and run it.

This safely adds (without dropping or overwriting existing rows):
- `public.problems.canonical_key` (+ index)
- First-solve columns on `public.solved_problems` (`first_solved_date`, `difficulty_snapshot`, `overall_points_awarded`, `workload_points`, `canonical_key`, `duplicate_of_problem_key`, `difficulty_missing`, `created_at`) + indexes
- `public.daily_targets` (unique `(user_id, effective_date)`)
- `public.daily_target_changes` (append-only audit log for unlimited same-day edits)
- `public.monthly_goals` (per-user, per-month question goal — separate from daily workload targets; also available standalone in `neon/migrations/002_monthly_goals.sql`)
- `public.refresh_runs` (with single-`running` partial unique index for overlap protection)
- `public.weekly_results` (historical weekly consistency snapshots & consequences)

## 3. Review overall points recalculation (dry-run first)

```bash
node --env-file=.env.production.local scripts/recalculate-overall-points.mjs --dry-run
```

Review the old (`10/20/40`) vs new (`1/2/3`) totals and any flagged rows with missing difficulty. Once approved, run without `--dry-run`:

```bash
node --env-file=.env.production.local scripts/recalculate-overall-points.mjs
```

## 4. Verify GitHub Actions cron secrets

Confirm the repository has both secrets configured so `.github/workflows/profile-sync.yml` runs on the `0,30 * * * *` schedule (`:00` and `:30` IST/UTC):
- `TRACKER_URL`
- `CRON_SECRET`
