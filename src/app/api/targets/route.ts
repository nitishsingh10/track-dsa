import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { getDatabase } from "@/lib/db";
import {
  DEFAULT_DAILY_TARGET_POINTS,
  MIN_DAILY_TARGET_POINTS,
  resolveTargetForDate,
  type DailyTargetRow,
} from "@/lib/accountability";
import { normalizeDateKey, todayDateKeyIST, tomorrowDateKeyIST, pointsForDifficulty } from "@/lib/scoring";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type TargetChangeLogRow = {
  id: string;
  effective_date: string;
  previous_target_points: number | null;
  new_target_points: number;
  saved_at: string;
};

async function fetchTargetChangeLog(
  sql: ReturnType<typeof getDatabase>,
  userId: string,
): Promise<{ changeLog: TargetChangeLogRow[]; auditLogAvailable: boolean }> {
  try {
    const rows = await sql`
      select
        id::text as id,
        effective_date::text as effective_date,
        previous_target_points,
        new_target_points,
        saved_at::text as saved_at
      from public.daily_target_changes
      where user_id = ${userId}
      order by saved_at desc, id desc
      limit 50
    `;
    const changeLog = (rows as { id: unknown; effective_date: unknown; previous_target_points: unknown; new_target_points: unknown; saved_at: unknown }[]).map((r) => ({
      id: String(r.id),
      effective_date: normalizeDateKey(r.effective_date) ?? "",
      previous_target_points:
        r.previous_target_points === null || r.previous_target_points === undefined
          ? null
          : Number(r.previous_target_points),
      new_target_points: Number(r.new_target_points),
      saved_at: String(r.saved_at),
    }));
    return { changeLog, auditLogAvailable: true };
  } catch {
    return { changeLog: [], auditLogAvailable: false };
  }
}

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
      history = (rows as { effective_date: unknown; target_points: unknown }[])
        .map((r) => ({
          effective_date: normalizeDateKey(r.effective_date) ?? "",
          target_points: Math.max(MIN_DAILY_TARGET_POINTS, Number(r.target_points)),
        }))
        .filter((r) => Boolean(r.effective_date) && Number.isFinite(r.target_points) && r.target_points >= MIN_DAILY_TARGET_POINTS);
    } catch {
      migrationRequired = true;
    }

    const [{ changeLog, auditLogAvailable }, todayRows] = await Promise.all([
      migrationRequired
        ? Promise.resolve({ changeLog: [] as TargetChangeLogRow[], auditLogAvailable: false })
        : fetchTargetChangeLog(sql, session.sub),
      sql`
        select p.difficulty
        from public.solved_problems s
        join public.problems p on p.problem_key = s.problem_key
        where s.user_id = ${session.sub}
          and s.source in ('leetcode', 'geeksforgeeks')
          and s.solved_at is not null
          and to_char(s.solved_at at time zone 'Asia/Kolkata', 'YYYY-MM-DD') = ${todayIST}
      `,
    ]);

    const todayWorkload = (todayRows as { difficulty: string }[]).reduce(
      (sum, row) => sum + pointsForDifficulty(row.difficulty),
      0,
    );
    const activeTargetToday = resolveTargetForDate(history, todayIST);
    const pendingRow = history.find((row) => row.effective_date === tomorrowIST);
    const pendingTargetTomorrow = pendingRow ? pendingRow.target_points : null;

    return NextResponse.json({
      todayIST,
      tomorrowIST,
      activeTargetToday,
      pendingTargetTomorrow,
      defaultTargetPoints: DEFAULT_DAILY_TARGET_POINTS,
      minTargetPoints: MIN_DAILY_TARGET_POINTS,
      todayWorkload,
      history,
      changeLog,
      auditLogAvailable,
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
  if (!Number.isInteger(raw) || raw < MIN_DAILY_TARGET_POINTS || raw > 1000) {
    return NextResponse.json(
      {
        error: `Minimum daily target is ${MIN_DAILY_TARGET_POINTS} workload points. Enter a whole number between ${MIN_DAILY_TARGET_POINTS} and 1000.`,
      },
      { status: 400 },
    );
  }

  // Server-authoritative effective date: ALWAYS tomorrow at 00:00 IST.
  // Any client-submitted date or timestamp is intentionally ignored.
  // Unlimited same-day edits are allowed; each valid save updates tomorrow's row
  // atomically and appends an entry to daily_target_changes.
  const todayIST = todayDateKeyIST();
  const tomorrowIST = tomorrowDateKeyIST();

  try {
    const sql = getDatabase();
    let auditLogAvailable = true;

    try {
      // Single atomic CTE guarantees deterministic concurrency:
      // captures previous value, upserts tomorrow's unique target row, and logs the change.
      await sql`
        with prev as (
          select target_points
          from public.daily_targets
          where user_id = ${session.sub}
            and effective_date = ${tomorrowIST}::date
          for update
        ),
        upserted as (
          insert into public.daily_targets (user_id, effective_date, target_points, created_at, updated_at)
          values (${session.sub}, ${tomorrowIST}::date, ${raw}, now(), now())
          on conflict (user_id, effective_date) do update set
            target_points = excluded.target_points,
            updated_at = now()
          returning target_points, effective_date
        )
        insert into public.daily_target_changes (
          user_id, effective_date, previous_target_points, new_target_points, saved_at
        )
        select
          ${session.sub},
          ${tomorrowIST}::date,
          (select target_points from prev limit 1),
          upserted.target_points,
          now()
        from upserted
      `;
    } catch (cteError) {
      // If daily_target_changes hasn't been migrated yet, fall back to atomic upsert on daily_targets
      // without faking audit availability.
      const msg = cteError instanceof Error ? cteError.message : String(cteError);
      if (msg.includes("daily_target_changes")) {
        auditLogAvailable = false;
        await sql`
          insert into public.daily_targets (user_id, effective_date, target_points, created_at, updated_at)
          values (${session.sub}, ${tomorrowIST}::date, ${raw}, now(), now())
          on conflict (user_id, effective_date) do update set
            target_points = excluded.target_points,
            updated_at = now()
        `;
      } else {
        throw cteError;
      }
    }

    const [rows, audit] = await Promise.all([
      sql`
        select effective_date::text as effective_date, target_points
        from public.daily_targets
        where user_id = ${session.sub}
        order by effective_date desc
        limit 90
      `,
      auditLogAvailable
        ? fetchTargetChangeLog(sql, session.sub)
        : Promise.resolve({ changeLog: [] as TargetChangeLogRow[], auditLogAvailable: false }),
    ]);

    const history: DailyTargetRow[] = (rows as { effective_date: unknown; target_points: unknown }[])
      .map((r) => ({
        effective_date: normalizeDateKey(r.effective_date) ?? "",
        target_points: Math.max(MIN_DAILY_TARGET_POINTS, Number(r.target_points)),
      }))
      .filter((r) => Boolean(r.effective_date) && Number.isFinite(r.target_points) && r.target_points >= MIN_DAILY_TARGET_POINTS);
    const confirmedPending =
      history.find((row) => row.effective_date === tomorrowIST)?.target_points ?? raw;

    return NextResponse.json({
      todayIST,
      tomorrowIST,
      activeTargetToday: resolveTargetForDate(history, todayIST),
      pendingTargetTomorrow: confirmedPending,
      history,
      changeLog: audit.changeLog,
      auditLogAvailable: audit.auditLogAvailable,
      message: `Saved! Your new target of ${confirmedPending} workload pts takes effect on ${tomorrowIST} at 00:00 IST.`,
      lockMessage: "Your target for today is locked. Any changes you make now will take effect tomorrow.",
    });
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Could not save your daily target. Ensure the latest database migration has been applied.",
      },
      { status: 503 },
    );
  }
}
