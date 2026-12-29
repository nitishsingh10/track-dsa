-- Backward-compatible migration for per-user, per-month question goals.
-- Safe to rerun (fully idempotent). Separate from daily workload targets.

create table if not exists public.monthly_goals (
  user_id uuid not null references public.app_users (id) on delete cascade,
  month_key text not null check (month_key ~ '^\d{4}-\d{2}$'),
  target_questions integer not null check (target_questions > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, month_key)
);

create index if not exists monthly_goals_user_month_idx
  on public.monthly_goals (user_id, month_key desc);
