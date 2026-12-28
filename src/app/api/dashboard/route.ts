import { NextResponse } from "next/server";
import { clearSessionCookie, getSession } from "@/lib/auth";
import { getDatabase } from "@/lib/db";
import { getLatestRefreshStatus } from "@/lib/platform-batch-sync";
import { computeAllTimeScore, computeStreakFromDates, computeWeeklyWorkload } from "@/lib/scoring";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type RawLeaderRow = {
  id: string;
  display_name: string;
  leetcode_username: string;
  solved_count: number;
  solved_this_week: number;
  easy_count: number;
  medium_count: number;
  hard_count: number;
  weekly_easy: number;
  weekly_medium: number;
  weekly_hard: number;
  missing_difficulty_count: number;
  solved_days: string[] | null;
};

export async function GET() {
  const session = await getSession();
  if (session?.role !== "user") return NextResponse.json({ error: "Sign in to open your dashboard." }, { status: 401 });
  try {
    const sql = getDatabase();
    const [profiles, questions, rawLeaders, refreshStatus] = await Promise.all([
      sql`select id, email, display_name, leetcode_username, gfg_username, github_username, daily_goal, bio, profile_complete from public.app_users where id = ${session.sub} limit 1`,
      sql`select p.problem_key, p.title, p.platform, p.difficulty, p.topic, p.url, s.solved_at, (s.problem_key is not null) as solved from public.problems p left join public.solved_problems s on s.problem_key = p.problem_key and s.user_id = ${session.sub} and s.source in ('leetcode', 'geeksforgeeks') order by p.title`,
      sql`
        select
          u.id,
          u.display_name,
          u.leetcode_username,
          count(s.problem_key)::int as solved_count,
          count(s.problem_key) filter (
            where s.solved_at >= (date_trunc('week', timezone('Asia/Kolkata', now())) at time zone 'Asia/Kolkata')
          )::int as solved_this_week,
          count(s.problem_key) filter (where p.difficulty = 'Easy')::int as easy_count,
          count(s.problem_key) filter (where p.difficulty = 'Medium')::int as medium_count,
          count(s.problem_key) filter (where p.difficulty = 'Hard')::int as hard_count,
          count(s.problem_key) filter (
            where s.solved_at >= (date_trunc('week', timezone('Asia/Kolkata', now())) at time zone 'Asia/Kolkata')
              and p.difficulty = 'Easy'
          )::int as weekly_easy,
          count(s.problem_key) filter (
            where s.solved_at >= (date_trunc('week', timezone('Asia/Kolkata', now())) at time zone 'Asia/Kolkata')
              and p.difficulty = 'Medium'
          )::int as weekly_medium,
          count(s.problem_key) filter (
            where s.solved_at >= (date_trunc('week', timezone('Asia/Kolkata', now())) at time zone 'Asia/Kolkata')
              and p.difficulty = 'Hard'
          )::int as weekly_hard,
          count(s.problem_key) filter (
            where p.difficulty is null or p.difficulty not in ('Easy', 'Medium', 'Hard')
          )::int as missing_difficulty_count,
          coalesce(
            array_agg(distinct to_char(s.solved_at at time zone 'Asia/Kolkata', 'YYYY-MM-DD'))
            filter (where s.solved_at is not null),
            '{}'
          ) as solved_days
        from public.app_users u
        left join public.solved_problems s on s.user_id = u.id and s.source in ('leetcode', 'geeksforgeeks')
        left join public.problems p on p.problem_key = s.problem_key
        where u.profile_complete = true
        group by u.id
      `,
      getLatestRefreshStatus(),
    ]);
    if (!profiles[0]) {
      return clearSessionCookie(NextResponse.json({ error: "This account is no longer available." }, { status: 401 }));
    }

    const sorted = (rawLeaders as RawLeaderRow[])
      .map((row) => {
        const streak = computeStreakFromDates(row.solved_days ?? []);
        const base = {
          id: row.id,
          display_name: row.display_name,
          leetcode_username: row.leetcode_username,
          solved_count: row.solved_count,
          solved_this_week: row.solved_this_week,
          easy_count: row.easy_count,
          medium_count: row.medium_count,
          hard_count: row.hard_count,
          weekly_easy: row.weekly_easy,
          weekly_medium: row.weekly_medium,
          weekly_hard: row.weekly_hard,
          missing_difficulty_count: row.missing_difficulty_count,
          streak,
        };
        return {
          ...base,
          // Cumulative overall points: (Easy × 1) + (Medium × 3) + (Hard × 5)
          score: computeAllTimeScore(base),
          // Separate weekly workload points (weekly consistency 0..7 is served by /api/weekly-leaderboard)
          weekly_score: computeWeeklyWorkload(base),
        };
      })
      .sort((a, b) => b.score - a.score || b.solved_count - a.solved_count || a.display_name.localeCompare(b.display_name))
      .slice(0, 50);

    // Assign competition ranking for overall leaderboard
    const leaders = sorted.map((item, idx) => {
      let rank = idx + 1;
      if (idx > 0 && item.score === sorted[idx - 1].score) {
        rank = sorted.findIndex((x) => x.score === item.score) + 1;
      }
      return { ...item, rank };
    });

    return NextResponse.json({ profile: profiles[0], questions, leaderboard: leaders, refreshStatus });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Could not load the dashboard." }, { status: 503 });
  }
}
