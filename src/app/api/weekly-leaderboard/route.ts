import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { getDatabase } from "@/lib/db";
import {
  rankWeeklyLeaderboard,
  type CandidateWeeklyInput,
  type DailyTargetRow,
} from "@/lib/accountability";
import { getLatestRefreshStatus } from "@/lib/platform-batch-sync";
import { addDaysToDateKey, getWeekBoundsIST, pointsForDifficulty, todayDateKeyIST } from "@/lib/scoring";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const session = await getSession();
  if (session?.role !== "user") {
    return NextResponse.json({ error: "Sign in to view the weekly leaderboard." }, { status: 401 });
  }

  const url = new URL(request.url);
  const requestedWeek = url.searchParams.get("weekStart");
  const todayIST = todayDateKeyIST();
  const currentBounds = getWeekBoundsIST(todayIST);
  const bounds =
    requestedWeek && /^\d{4}-\d{2}-\d{2}$/.test(requestedWeek)
      ? getWeekBoundsIST(requestedWeek)
      : currentBounds;

  const isCurrentWeek = bounds.weekStart === currentBounds.weekStart;
  const isFinalized = bounds.weekEnd < todayIST;

  try {
    const sql = getDatabase();
    const [rawUsers, rawSolves, refreshStatus] = await Promise.all([
      sql`
        select id, display_name, leetcode_username, gfg_username
        from public.app_users
        where profile_complete = true
        order by display_name asc
      `,
      sql`
        select
          s.user_id,
          to_char(s.solved_at at time zone 'Asia/Kolkata', 'YYYY-MM-DD') as solve_date,
          p.difficulty
        from public.solved_problems s
        join public.problems p on p.problem_key = s.problem_key
        where s.source in ('leetcode', 'geeksforgeeks')
          and s.solved_at is not null
          and to_char(s.solved_at at time zone 'Asia/Kolkata', 'YYYY-MM-DD') >= ${bounds.weekStart}
          and to_char(s.solved_at at time zone 'Asia/Kolkata', 'YYYY-MM-DD') <= ${bounds.weekEnd}
      `,
      getLatestRefreshStatus(),
    ]);
    const users = rawUsers as { id: string; display_name: string; leetcode_username: string; gfg_username: string }[];
    const solves = rawSolves as { user_id: string; solve_date: string; difficulty: string }[];

    // Fetch targets gracefully (pre-migration safe)
    let allTargets: { user_id: string; effective_date: string; target_points: number }[] = [];
    try {
      const targetRows = await sql`
        select user_id, effective_date::text as effective_date, target_points
        from public.daily_targets
        where effective_date <= ${addDaysToDateKey(bounds.weekEnd, 2)}::date
        order by effective_date asc
      `;
      allTargets = (targetRows as { user_id: string; effective_date: string; target_points: number }[]).map((r) => ({
        user_id: r.user_id,
        effective_date: r.effective_date.slice(0, 10),
        target_points: Number(r.target_points),
      }));
    } catch {
      allTargets = [];
    }

    // Identify dates where all refresh runs failed (to avoid falsely penalizing)
    const incompleteSyncDates = new Set<string>();
    try {
      const runRows = await sql`
        select
          to_char(started_at at time zone 'Asia/Kolkata', 'YYYY-MM-DD') as run_date,
          count(*) filter (where status in ('success', 'partial_failure'))::int as ok_runs,
          count(*) filter (where status = 'failed')::int as failed_runs
        from public.refresh_runs
        where to_char(started_at at time zone 'Asia/Kolkata', 'YYYY-MM-DD') >= ${bounds.weekStart}
          and to_char(started_at at time zone 'Asia/Kolkata', 'YYYY-MM-DD') <= ${bounds.weekEnd}
        group by 1
      ` as { run_date: string; ok_runs: number; failed_runs: number }[];
      for (const r of runRows) {
        if (r.failed_runs > 0 && r.ok_runs === 0) {
          incompleteSyncDates.add(r.run_date);
        }
      }
    } catch {
      // Table not migrated yet
    }

    const targetsByUser = new Map<string, DailyTargetRow[]>();
    for (const t of allTargets) {
      const list = targetsByUser.get(t.user_id) ?? [];
      list.push({ effective_date: t.effective_date, target_points: t.target_points });
      targetsByUser.set(t.user_id, list);
    }

    const workloadByUser = new Map<string, Record<string, number>>();
    for (const s of solves) {
      const map = workloadByUser.get(s.user_id) ?? {};
      map[s.solve_date] = (map[s.solve_date] ?? 0) + pointsForDifficulty(s.difficulty);
      workloadByUser.set(s.user_id, map);
    }

    const inputs: CandidateWeeklyInput[] = users.map((u) => ({
      id: u.id,
      display_name: u.display_name,
      leetcode_username: u.leetcode_username,
      gfg_username: u.gfg_username,
      targets: targetsByUser.get(u.id) ?? [],
      workloadByDate: workloadByUser.get(u.id) ?? {},
      incompleteSyncDates,
    }));

    const rankings = rankWeeklyLeaderboard(inputs, bounds.weekStart);

    // Persist snapshot for completed past weeks (non-blocking, idempotent)
    if (isFinalized && rankings.length > 0) {
      Promise.all(
        rankings.map((row) =>
          sql`
            insert into public.weekly_results (
              week_start, week_end, user_id, weekly_points, completed_days,
              evaluated_days, missed_days, missed_actual_workload, missed_target_workload,
              missed_completion_pct, rank, has_consequence, sync_incomplete,
              is_finalized, daily_breakdown, computed_at
            )
            values (
              ${bounds.weekStart}::date, ${bounds.weekEnd}::date, ${row.id},
              ${row.weeklyPoints}, ${row.completedDays}, ${row.evaluatedDays},
              ${row.missedDays}, ${row.missedActualWorkload}, ${row.missedTargetWorkload},
              ${row.missedCompletionPct}, ${row.rank}, ${row.hasConsequence},
              ${row.syncIncomplete}, true, ${JSON.stringify(row.dailyBreakdown)}::jsonb, now()
            )
            on conflict (week_start, user_id) do update set
              weekly_points = excluded.weekly_points,
              completed_days = excluded.completed_days,
              evaluated_days = excluded.evaluated_days,
              missed_days = excluded.missed_days,
              missed_actual_workload = excluded.missed_actual_workload,
              missed_target_workload = excluded.missed_target_workload,
              missed_completion_pct = excluded.missed_completion_pct,
              rank = excluded.rank,
              has_consequence = excluded.has_consequence,
              sync_incomplete = excluded.sync_incomplete,
              daily_breakdown = excluded.daily_breakdown,
              computed_at = now()
          `.catch(() => {}),
        ),
      ).catch(() => {});
    }

    // Recent 8 selectable Monday–Sunday weeks (including current week)
    const availableWeeks = Array.from({ length: 8 }, (_, idx) => {
      const start = addDaysToDateKey(currentBounds.weekStart, -7 * idx);
      return getWeekBoundsIST(start);
    }).map((w) => ({
      weekStart: w.weekStart,
      weekEnd: w.weekEnd,
      isCurrent: w.weekStart === currentBounds.weekStart,
    }));

    return NextResponse.json({
      weekStart: bounds.weekStart,
      weekEnd: bounds.weekEnd,
      isCurrentWeek,
      isFinalized,
      todayIST,
      availableWeeks,
      rankings,
      refreshStatus,
    });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Could not load weekly leaderboard." },
      { status: 503 },
    );
  }
}
