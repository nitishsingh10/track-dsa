-- M3 Migration: First-solve uniqueness, 1/3/5 scoring, daily workload targets,
-- weekly consistency results, and scheduled refresh tracking.
-- Safe to rerun (fully idempotent).

create extension if not exists pgcrypto;

-- 1. Optional canonical cross-platform key on problems (never guessed; set only when reliably known)
alter table public.problems
  add column if not exists canonical_key text;

create index if not exists problems_canonical_key_idx
  on public.problems (canonical_key)
  where canonical_key is not null;

-- 2. First-solve-only audit & point columns on solved_problems
alter table public.solved_problems
  add column if not exists first_solved_date date,
  add column if not exists difficulty_snapshot text,
  add column if not exists overall_points_awarded integer not null default 0,
  add column if not exists workload_points integer not null default 0,
  add column if not exists canonical_key text,
  add column if not exists duplicate_of_problem_key text,
  add column if not exists difficulty_missing boolean not null default false,
  add column if not exists created_at timestamptz not null default now();

-- Backfill first_solved_date in Asia/Kolkata where solved_at exists and first_solved_date is null
update public.solved_problems
set first_solved_date = (solved_at at time zone 'Asia/Kolkata')::date
where solved_at is not null
  and first_solved_date is null;

-- Enforce cross-platform uniqueness only when a reliable canonical_key is present
-- and the row is the primary (non-duplicate) first solve for that user.
create unique index if not exists solved_problems_user_canonical_unique_idx
  on public.solved_problems (user_id, canonical_key)
  where canonical_key is not null and duplicate_of_problem_key is null;

create index if not exists solved_problems_user_first_date_idx
  on public.solved_problems (user_id, first_solved_date desc);

-- 3. Recalculate overall_points_awarded and workload_points idempotently using 1/3/5 rules
-- Missing or unrecognized difficulty is flagged and excluded (0 pts), never guessed.
update public.solved_problems s
set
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
where p.problem_key = s.problem_key;

-- 4. Daily workload target history (server-authoritative, IST effective_date)
create table if not exists public.daily_targets (
  user_id uuid not null references public.app_users (id) on delete cascade,
  effective_date date not null,
  target_points integer not null check (target_points > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, effective_date)
);

create index if not exists daily_targets_user_effective_idx
  on public.daily_targets (user_id, effective_date desc);

-- 4b. Append-only audit trail for unlimited same-day changes to tomorrow's target
create table if not exists public.daily_target_changes (
  id bigserial primary key,
  user_id uuid not null references public.app_users (id) on delete cascade,
  effective_date date not null,
  previous_target_points integer,
  new_target_points integer not null check (new_target_points > 0),
  saved_at timestamptz not null default now()
);

create index if not exists daily_target_changes_user_saved_idx
  on public.daily_target_changes (user_id, saved_at desc);

-- 5. Scheduled refresh history & overlap lock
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
);

create unique index if not exists refresh_runs_single_running_idx
  on public.refresh_runs (status)
  where status = 'running';

create index if not exists refresh_runs_started_at_idx
  on public.refresh_runs (started_at desc);

-- 6. Historical weekly consistency snapshots & consequences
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
);

create index if not exists weekly_results_week_rank_idx
  on public.weekly_results (week_start desc, rank asc);
