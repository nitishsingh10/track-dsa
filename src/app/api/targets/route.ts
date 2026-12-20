import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { getDatabase } from "@/lib/db";
import { resolveTargetForDate, type DailyTargetRow } from "@/lib/accountability";
import { todayDateKeyIST, tomorrowDateKeyIST, pointsForDifficulty } from "@/lib/scoring";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const session = await getSession();
  if (session?.role !== "user") {
    return NextResponse.json({ error: "Sign in to view your daily target." }, { status: 401 });
  }

  const todayIST = todayDateKeyIST();
  const tomorrowIST = tomorrowDateKeyIST();

  try {
    const sql = getDatabase();
    let history: DailyTargetRow[] = [];
    let migrationRequired = false;

    try {
      const rows = await sql`
        select effective_date::text as effective_date, target_points
        from public.daily_targets
        where user_id = ${session.sub}
        order by effective_date desc
        limit 90
      `;
      history = (rows as { effective_date: string; target_points: number }[]).map((r) => ({
        effective_date: r.effective_date.slice(0, 10),
        target_points: Number(r.target_points),
      }));
    } catch {
      migrationRequired = true;
    }

    // Today's actual first-solve workload points in Asia/Kolkata
    const todayRows = await sql`
      select p.difficulty
      from public.solved_problems s
      join public.problems p on p.problem_key = s.problem_key
      where s.user_id = ${session.sub}
        and s.source in ('leetcode', 'geeksforgeeks')
        and s.solved_at is not null
        and to_char(s.solved_at at time zone 'Asia/Kolkata', 'YYYY-MM-DD') = ${todayIST}
    ` as { difficulty: string }[];

    const todayWorkload = todayRows.reduce((sum, row) => sum + pointsForDifficulty(row.difficulty), 0);
    const activeTargetToday = resolveTargetForDate(history, todayIST);
    const pendingRow = history.find((row) => row.effective_date === tomorrowIST);
    const pendingTargetTomorrow = pendingRow ? pendingRow.target_points : null;

    return NextResponse.json({
      todayIST,
      tomorrowIST,
      activeTargetToday,
      pendingTargetTomorrow,
      todayWorkload,
      history,
      migrationRequired,
      lockMessage: "Your target for today is locked. Any changes you make now will take effect tomorrow.",
    });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Could not load daily targets." },
      { status: 503 },
    );
  }
}

export async function PUT(request: Request) {
  const session = await getSession();
  if (session?.role !== "user") {
    return NextResponse.json({ error: "Sign in to update your daily target." }, { status: 401 });
  }

  const body = await request.json().catch(() => ({})) as { target_points?: unknown };
  const raw = Number(body.target_points);
  if (!Number.isInteger(raw) || raw <= 0 || raw > 1000) {
    return NextResponse.json(
      { error: "Enter a valid positive whole number of workload points (1–1000)." },
      { status: 400 },
    );
  }

  // Server-authoritative effective date: ALWAYS tomorrow at 00:00 IST.
  // Any client-submitted date or timestamp is intentionally ignored.
  const todayIST = todayDateKeyIST();
  const tomorrowIST = tomorrowDateKeyIST();

  try {
    const sql = getDatabase();
    await sql`
      insert into public.daily_targets (user_id, effective_date, target_points, created_at, updated_at)
      values (${session.sub}, ${tomorrowIST}::date, ${raw}, now(), now())
      on conflict (user_id, effective_date) do update set
        target_points = excluded.target_points,
        updated_at = now()
    `;

    const rows = await sql`
      select effective_date::text as effective_date, target_points
      from public.daily_targets
      where user_id = ${session.sub}
      order by effective_date desc
      limit 90
    `;
    const history: DailyTargetRow[] = (rows as { effective_date: string; target_points: number }[]).map((r) => ({
      effective_date: r.effective_date.slice(0, 10),
      target_points: Number(r.target_points),
    }));

    return NextResponse.json({
      todayIST,
      tomorrowIST,
      activeTargetToday: resolveTargetForDate(history, todayIST),
      pendingTargetTomorrow: raw,
      history,
      message: `Saved! Your new target of ${raw} workload pts takes effect on ${tomorrowIST} at 00:00 IST.`,
      lockMessage: "Your target for today is locked. Any changes you make now will take effect tomorrow.",
    });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Could not save your daily target. Ensure the latest database migration has been applied." },
      { status: 503 },
    );
  }
}
