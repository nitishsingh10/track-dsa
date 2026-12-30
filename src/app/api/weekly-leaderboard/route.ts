import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { getDatabase } from "@/lib/db";
import {
  rankWeeklyLeaderboard,
  type CandidateWeeklyInput,
  type DailyDifficultyBreakdown,
  type DailyTargetRow,
} from "@/lib/accountability";
import { getLatestRefreshStatus } from "@/lib/platform-batch-sync";
import {
  addDaysToDateKey,
  getWeekBoundsIST,
  normalizeDateKey,
  normalizeDifficulty,
  pointsForDifficulty,
  todayDateKeyIST,
} from "@/lib/scoring";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type SolveRow = {
  user_id: string;
  problem_key: string;
  solve_date: string | Date | null;
  difficulty: string | null;
};

function isMissingRelationOrColumnError(error: unknown): boolean {
  const msg = error instanceof Error ? error.message : String(error);
  return msg.toLowerCase().includes("does not exist");
}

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
    const [rawUsers, refreshStatus] = await Promise.all([
      sql`
        select id, display_name, leetcode_username, gfg_username
        from public.app_users
        where profile_complete = true
        order by display_name asc
      `,
      getLatestRefreshStatus(),
    ]);
    const users = rawUsers as {
      id: string;
      display_name: string;
      leetcode_username: string;
      gfg_username: string;
    }[];

    // Fetch solved questions for the week using earliest reliable IST date.
    // Deduplicate by (user_id, problem_key) and skip confirmed cross-platform duplicates.
    // Gracefully fall back if M3 columns have not yet been migrated.
    let solves: SolveRow[] = [];
    try {
      const rawSolves = await sql`
        select distinct on (s.user_id, s.problem_key)
          s.user_id,
          s.problem_key,
          to_char(
            coalesce(s.first_solved_date, (s.solved_at at time zone 'Asia/Kolkata')::date),
            'YYYY-MM-DD'
          ) as solve_date,
          coalesce(p.difficulty, s.difficulty_snapshot) as difficulty
        from public.solved_problems s
        left join public.problems p on p.problem_key = s.problem_key
        where lower(s.source) in ('leetcode', 'geeksforgeeks')
          and s.duplicate_of_problem_key is null
          and coalesce(s.first_solved_date, (s.solved_at at time zone 'Asia/Kolkata')::date) is not null
          and to_char(
            coalesce(s.first_solved_date, (s.solved_at at time zone 'Asia/Kolkata')::date),
            'YYYY-MM-DD'
          ) >= ${bounds.weekStart}
          and to_char(
            coalesce(s.first_solved_date, (s.solved_at at time zone 'Asia/Kolkata')::date),
            'YYYY-MM-DD'
          ) <= ${bounds.weekEnd}
        order by s.user_id, s.problem_key, s.solved_at asc nulls last
      `;
      solves = rawSolves as SolveRow[];
    } catch (error) {
      if (!isMissingRelationOrColumnError(error)) throw error;
      const rawSolves = await sql`
        select distinct on (s.user_id, s.problem_key)
          s.user_id,
          s.problem_key,
          to_char(s.solved_at at time zone 'Asia/Kolkata', 'YYYY-MM-DD') as solve_date,
          p.difficulty
        from public.solved_problems s
        left join public.problems p on p.problem_key = s.problem_key
        where lower(s.source) in ('leetcode', 'geeksforgeeks')
          and s.solved_at is not null
          and to_char(s.solved_at at time zone 'Asia/Kolkata', 'YYYY-MM-DD') >= ${bounds.weekStart}
          and to_char(s.solved_at at time zone 'Asia/Kolkata', 'YYYY-MM-DD') <= ${bounds.weekEnd}
        order by s.user_id, s.problem_key, s.solved_at asc nulls last
      `;
      solves = rawSolves as SolveRow[];
    }

    // Fetch targets gracefully — distinguish missing table from other errors
    let allTargets: { user_id: string; effective_date: string; target_points: number }[] = [];
    let targetsTableMissing = false;
    try {
      const targetRows = await sql`
        select user_id, effective_date::text as effective_date, target_points
        from public.daily_targets
        where effective_date <= ${addDaysToDateKey(bounds.weekEnd, 2)}::date
        order by effective_date asc
      `;
      for (const r of targetRows as { user_id: string; effective_date: unknown; target_points: unknown }[]) {
        const effDate = normalizeDateKey(r.effective_date);
        const pts = Number(r.target_points);
        if (!effDate || !Number.isFinite(pts) || pts <= 0) continue;
        allTargets.push({ user_id: r.user_id, effective_date: effDate, target_points: pts });
      }
    } catch (error) {
      if (isMissingRelationOrColumnError(error)) {
        targetsTableMissing = true;
      } else {
        console.error("Failed to load daily_targets for weekly leaderboard:", error instanceof Error ? error.message : String(error));
      }
      allTargets = [];
    }

    // Identify dates where all refresh runs failed (to avoid falsely penalizing missed days)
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
      `;
      for (const r of runRows as { run_date: unknown; ok_runs: number; failed_runs: number }[]) {
        const dKey = normalizeDateKey(r.run_date);
        if (dKey && Number(r.failed_runs) > 0 && Number(r.ok_runs) === 0) {
          incompleteSyncDates.add(dKey);
        }
      }
    } catch {
      // refresh_runs table not migrated yet
    }

    const targetsByUser = new Map<string, DailyTargetRow[]>();
    for (const t of allTargets) {
      const list = targetsByUser.get(t.user_id) ?? [];
      list.push({ effective_date: t.effective_date, target_points: t.target_points });
      targetsByUser.set(t.user_id, list);
    }

    const workloadByUser = new Map<string, Record<string, number>>();
    const difficultyByUser = new Map<string, Record<string, DailyDifficultyBreakdown>>();
    const seenSolveKeys = new Set<string>();
    let missingDifficultyTotal = 0;

    for (const s of solves) {
      const solveDate = normalizeDateKey(s.solve_date);
      if (!solveDate) continue;
      const dedupeKey = `${s.user_id}::${s.problem_key}`;
      if (seenSolveKeys.has(dedupeKey)) continue;
      seenSolveKeys.add(dedupeKey);

      const normDiff = normalizeDifficulty(s.difficulty);
      const pts = pointsForDifficulty(normDiff);

      const wMap = workloadByUser.get(s.user_id) ?? {};
      wMap[solveDate] = (wMap[solveDate] ?? 0) + pts;
      workloadByUser.set(s.user_id, wMap);

      const dMap = difficultyByUser.get(s.user_id) ?? {};
      const entry = dMap[solveDate] ?? { easy: 0, medium: 0, hard: 0, missingDifficulty: 0 };
      if (normDiff === "Easy") entry.easy += 1;
      else if (normDiff === "Medium") entry.medium += 1;
      else if (normDiff === "Hard") entry.hard += 1;
      else {
        entry.missingDifficulty += 1;
        missingDifficultyTotal += 1;
      }
      dMap[solveDate] = entry;
      difficultyByUser.set(s.user_id, dMap);
    }

    const inputs: CandidateWeeklyInput[] = users.map((u) => ({
      id: u.id,
      display_name: u.display_name,
      leetcode_username: u.leetcode_username,
      gfg_username: u.gfg_username,
      targets: targetsByUser.get(u.id) ?? [],
      workloadByDate: workloadByUser.get(u.id) ?? {},
      difficultyByDate: difficultyByUser.get(u.id) ?? {},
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
      diagnostics: {
        targetsTableMissing,
        solvesMatchedInWeek: seenSolveKeys.size,
        targetsLoaded: allTargets.length,
        missingDifficultyTotal,
        incompleteSyncDatesCount: incompleteSyncDates.size,
      },
    });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Could not load weekly leaderboard." },
      { status: 503 },
    );
  }
}
