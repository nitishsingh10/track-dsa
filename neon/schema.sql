create extension if not exists pgcrypto;

create table if not exists public.app_users (
  id uuid primary key default gen_random_uuid(),
  email text not null unique,
  password_hash text,
  display_name text not null default '',
  leetcode_username text not null default '',
  gfg_username text not null default '',
  github_username text not null default '',
  daily_goal integer not null default 5 check (daily_goal between 1 and 50),
  bio text not null default '',
  profile_complete boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.problems (
  problem_key text primary key,
  title text not null,
  platform text not null check (platform in ('LeetCode', 'GeeksforGeeks')),
  difficulty text not null check (difficulty in ('Easy', 'Medium', 'Hard')),
  topic text not null default 'General',
  url text not null,
  sheet_gid text not null default '0',
  canonical_key text,
  updated_at timestamptz not null default now()
);

create table if not exists public.solved_problems (
  user_id uuid not null references public.app_users (id) on delete cascade,
  problem_key text not null references public.problems (problem_key) on delete cascade,
  solved_at timestamptz,
  source text not null check (source in ('leetcode', 'geeksforgeeks')),
  first_solved_date date,
  difficulty_snapshot text,
  overall_points_awarded integer not null default 0,
  workload_points integer not null default 0,
  canonical_key text,
  duplicate_of_problem_key text,
  difficulty_missing boolean not null default false,
  created_at timestamptz not null default now(),
  primary key (user_id, problem_key)
);

create table if not exists public.daily_targets (
  user_id uuid not null references public.app_users (id) on delete cascade,
  effective_date date not null,
  target_points integer not null check (target_points > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, effective_date)
);

create table if not exists public.daily_target_changes (
  id bigserial primary key,
  user_id uuid not null references public.app_users (id) on delete cascade,
  effective_date date not null,
  previous_target_points integer,
  new_target_points integer not null check (new_target_points > 0),
  saved_at timestamptz not null default now()
);

create table if not exists public.monthly_goals (
  user_id uuid not null references public.app_users (id) on delete cascade,
  month_key text not null check (month_key ~ '^\d{4}-\d{2}$'),
  target_questions integer not null check (target_questions > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, month_key)
);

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

create table if not exists public.google_sheet_connection (
  id smallint primary key default 1 check (id = 1),
  google_email text not null,
  encrypted_refresh_token text not null,
  connected_at timestamptz not null default now()
);

create index if not exists problems_canonical_key_idx
  on public.problems (canonical_key)
  where canonical_key is not null;
create unique index if not exists solved_problems_user_canonical_unique_idx
  on public.solved_problems (user_id, canonical_key)
  where canonical_key is not null and duplicate_of_problem_key is null;
create index if not exists solved_problems_user_solved_at_idx
  on public.solved_problems (user_id, solved_at desc);
create index if not exists solved_problems_user_first_date_idx
  on public.solved_problems (user_id, first_solved_date desc);
create index if not exists solved_problems_solved_at_idx
  on public.solved_problems (solved_at desc);
create index if not exists daily_targets_user_effective_idx
  on public.daily_targets (user_id, effective_date desc);
create index if not exists daily_target_changes_user_saved_idx
  on public.daily_target_changes (user_id, saved_at desc);
create unique index if not exists refresh_runs_single_running_idx
  on public.refresh_runs (status)
  where status = 'running';
create index if not exists refresh_runs_started_at_idx
  on public.refresh_runs (started_at desc);
create index if not exists weekly_results_week_rank_idx
  on public.weekly_results (week_start desc, rank asc);
