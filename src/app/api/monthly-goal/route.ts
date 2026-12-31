import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { getDatabase } from "@/lib/db";
import { todayDateKeyIST } from "@/lib/scoring";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function currentMonthKeyIST(): string {
  return todayDateKeyIST().slice(0, 7); // YYYY-MM in Asia/Kolkata
}

function isMissingMonthlyGoalsSchemaError(error: unknown): boolean {
  const code = (error as { code?: string } | null)?.code;
  if (code === "42P01" || code === "42703") return true;
  const msg = error instanceof Error ? error.message.toLowerCase() : String(error).toLowerCase();
  return msg.includes("monthly_goals") && (msg.includes("does not exist") || msg.includes("relation"));
}

export async function GET() {
  const session = await getSession();
  if (session?.role !== "user") {
    return NextResponse.json({ error: "Sign in to view your monthly goal." }, { status: 401 });
  }

  const monthKey = currentMonthKeyIST();
  try {
    const sql = getDatabase();
    let targetQuestions: number | null = null;
    let history: { month_key: string; target_questions: number }[] = [];
    let migrationRequired = false;

    try {
      const rows = await sql`
        select month_key, target_questions
        from public.monthly_goals
        where user_id = ${session.sub}
        order by month_key desc
        limit 24
      `;
      history = (rows as { month_key: string; target_questions: number }[]).map((r) => ({
        month_key: r.month_key,
        target_questions: Number(r.target_questions),
      }));
      const current = history.find((r) => r.month_key === monthKey);
      targetQuestions = current ? current.target_questions : null;
    } catch (schemaError) {
      if (isMissingMonthlyGoalsSchemaError(schemaError)) {
        migrationRequired = true;
      } else {
        throw schemaError;
      }
    }

    // Count unique solved questions whose first solve date falls in the current IST month
    const solvedRows = await sql`
      select count(distinct s.problem_key)::int as solved_this_month
      from public.solved_problems s
      where s.user_id = ${session.sub}
        and s.source in ('leetcode', 'geeksforgeeks')
        and s.solved_at is not null
        and to_char(s.solved_at at time zone 'Asia/Kolkata', 'YYYY-MM') = ${monthKey}
    `;
    const solvedThisMonth = Number(
      (solvedRows[0] as { solved_this_month?: number } | undefined)?.solved_this_month ?? 0,
    );

    return NextResponse.json({
      monthKey,
      targetQuestions,
      solvedThisMonth,
      history,
      migrationRequired,
    });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Could not load monthly goal." },
      { status: 503 },
    );
  }
}

export async function PUT(request: Request) {
  const session = await getSession();
  if (session?.role !== "user") {
    return NextResponse.json({ error: "Sign in to update your monthly goal." }, { status: 401 });
  }

  const body = (await request.json().catch(() => ({}))) as { target_questions?: unknown };
  const raw = Number(body.target_questions);
  if (!Number.isInteger(raw) || raw <= 0 || raw > 10000) {
    return NextResponse.json(
      { error: "Enter a valid positive whole number of questions (1–10000)." },
      { status: 400 },
    );
  }

  // Server-authoritative month key in Asia/Kolkata (never trusts client month/date)
  const monthKey = currentMonthKeyIST();

  try {
    const sql = getDatabase();
    await sql`
      insert into public.monthly_goals (user_id, month_key, target_questions, created_at, updated_at)
      values (${session.sub}, ${monthKey}, ${raw}, now(), now())
      on conflict (user_id, month_key) do update set
        target_questions = excluded.target_questions,
        updated_at = now()
    `;

    const [historyRows, solvedRows] = await Promise.all([
      sql`
        select month_key, target_questions
        from public.monthly_goals
        where user_id = ${session.sub}
        order by month_key desc
        limit 24
      `,
      sql`
        select count(distinct s.problem_key)::int as solved_this_month
        from public.solved_problems s
        where s.user_id = ${session.sub}
          and s.source in ('leetcode', 'geeksforgeeks')
          and s.solved_at is not null
          and to_char(s.solved_at at time zone 'Asia/Kolkata', 'YYYY-MM') = ${monthKey}
      `,
    ]);

    return NextResponse.json({
      monthKey,
      targetQuestions: raw,
      solvedThisMonth: Number(
        (solvedRows[0] as { solved_this_month?: number } | undefined)?.solved_this_month ?? 0,
      ),
      history: (historyRows as { month_key: string; target_questions: number }[]).map((r) => ({
        month_key: r.month_key,
        target_questions: Number(r.target_questions),
      })),
      migrationRequired: false,
      message: `Saved! Monthly goal for ${monthKey} set to ${raw} questions.`,
    });
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Could not save monthly goal. Ensure neon/migrations/002_monthly_goals.sql has been applied.",
      },
      { status: 503 },
    );
  }
}
