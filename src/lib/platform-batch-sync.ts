import { getDatabase } from "@/lib/db";
import { syncPlatformForUser } from "@/lib/platform-sync";

type ProfileSyncStats = {
  accounts: number;
  scanned: number;
  matched: number;
  newSolves: number;
  failed: number;
};

export type RefreshStatusSummary = {
  lastAttemptedAt: string | null;
  lastSuccessfulAt: string | null;
  status: "running" | "success" | "partial_failure" | "failed" | "skipped_overlap" | "idle";
  errorSummary: string | null;
};

function sanitizeErrorMessage(error: unknown): string {
  const raw = error instanceof Error ? error.message : String(error);
  return raw
    .replace(/Bearer\s+[A-Za-z0-9\-._~+/]+=*/gi, "Bearer [REDACTED]")
    .replace(/postgres(?:ql)?:\/\/[^\s]+/gi, "[REDACTED_DB_URL]")
    .slice(0, 300);
}

export async function getLatestRefreshStatus(): Promise<RefreshStatusSummary> {
  try {
    const sql = getDatabase();
    const rows = await sql`
      select
        latest.started_at,
        latest.status,
        latest.error_summary,
        (
          select completed_at
          from public.refresh_runs
          where status in ('success', 'partial_failure')
            and completed_at is not null
          order by completed_at desc
          limit 1
        ) as last_successful_at
      from (
        select started_at, status, error_summary
        from public.refresh_runs
        where status <> 'skipped_overlap'
        order by started_at desc
        limit 1
      ) latest
    `;
    const latest = rows[0] as
      | {
          started_at?: string;
          status?: RefreshStatusSummary["status"];
          error_summary?: string | null;
          last_successful_at?: string | null;
        }
      | undefined;
    return {
      lastAttemptedAt: latest?.started_at ? new Date(latest.started_at).toISOString() : null,
      lastSuccessfulAt: latest?.last_successful_at ? new Date(latest.last_successful_at).toISOString() : null,
      status: latest?.status ?? "idle",
      errorSummary: latest?.error_summary ?? null,
    };
  } catch {
    return {
      lastAttemptedAt: null,
      lastSuccessfulAt: null,
      status: "idle",
      errorSummary: null,
    };
  }
}

export async function syncAllPlatformProfiles(triggerSource: "cron" | "manual" = "cron") {
  const sql = getDatabase();
  let runId: string | null = null;

  // Attempt to clear stale 'running' locks older than 10 minutes and acquire lock
  try {
    await sql`
      update public.refresh_runs
      set status = 'failed',
          completed_at = now(),
          error_summary = coalesce(error_summary, 'Timed out before completion.')
      where status = 'running'
        and started_at < now() - interval '10 minutes'
    `;

    const inserted = await sql`
      insert into public.refresh_runs (trigger_source, status)
      values (${triggerSource}, 'running')
      returning id
    ` as { id: string }[];
    runId = inserted[0]?.id ?? null;
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    // Unique index violation on status='running' means another refresh is active
    if (msg.includes("refresh_runs_single_running_idx") || msg.includes("duplicate key")) {
      return {
        skippedOverlap: true,
        users: 0,
        status: "skipped_overlap" as const,
        platforms: {
          LeetCode: { accounts: 0, scanned: 0, matched: 0, newSolves: 0, failed: 0 },
          GeeksforGeeks: { accounts: 0, scanned: 0, matched: 0, newSolves: 0, failed: 0 },
        },
      };
    }
    // If refresh_runs table does not exist yet (pre-migration), continue gracefully
    console.warn("Could not record refresh run start:", sanitizeErrorMessage(error));
  }

  const summary: Record<"LeetCode" | "GeeksforGeeks", ProfileSyncStats> = {
    LeetCode: { accounts: 0, scanned: 0, matched: 0, newSolves: 0, failed: 0 },
    GeeksforGeeks: { accounts: 0, scanned: 0, matched: 0, newSolves: 0, failed: 0 },
  };
  const errors: string[] = [];

  let userCount = 0;
  try {
    const users = await sql`
      select id, leetcode_username, gfg_username
      from public.app_users
      where leetcode_username <> '' or gfg_username <> ''
      order by created_at asc
    ` as { id: string; leetcode_username: string; gfg_username: string }[];
    userCount = users.length;

    // Sequential per user/platform to respect public rate limits
    for (const user of users) {
      for (const [platform, username] of [
        ["LeetCode", user.leetcode_username],
        ["GeeksforGeeks", user.gfg_username],
      ] as const) {
        if (!username?.trim()) continue;
        const stats = summary[platform];
        stats.accounts += 1;
        try {
          const result = await syncPlatformForUser(user.id, platform, username.trim());
          stats.scanned += result.scanned;
          stats.matched += result.matched;
          stats.newSolves += result.newSolves;
        } catch (error) {
          stats.failed += 1;
          const sanitized = `${platform}: ${sanitizeErrorMessage(error)}`;
          errors.push(sanitized);
          console.error(`Scheduled ${platform} sync failed for user ${user.id}:`, sanitized);
        }
      }
    }

    const totalAccounts = summary.LeetCode.accounts + summary.GeeksforGeeks.accounts;
    const totalFailed = summary.LeetCode.failed + summary.GeeksforGeeks.failed;
    const finalStatus: "success" | "partial_failure" | "failed" =
      totalFailed === 0
        ? "success"
        : totalFailed < totalAccounts
          ? "partial_failure"
          : "failed";

    if (runId) {
      await sql`
        update public.refresh_runs set
          completed_at = now(),
          status = ${finalStatus},
          users_processed = ${userCount},
          leetcode_accounts = ${summary.LeetCode.accounts},
          leetcode_scanned = ${summary.LeetCode.scanned},
          leetcode_matched = ${summary.LeetCode.matched},
          leetcode_failed = ${summary.LeetCode.failed},
          gfg_accounts = ${summary.GeeksforGeeks.accounts},
          gfg_scanned = ${summary.GeeksforGeeks.scanned},
          gfg_matched = ${summary.GeeksforGeeks.matched},
          gfg_failed = ${summary.GeeksforGeeks.failed},
          error_summary = ${errors.length ? errors.slice(0, 5).join(" | ").slice(0, 500) : null}
        where id = ${runId}
      `.catch(() => {});
    }

    return {
      skippedOverlap: false,
      users: userCount,
      status: finalStatus,
      platforms: summary,
      errorSummary: errors.length ? errors.slice(0, 5).join(" | ") : null,
    };
  } catch (error) {
    const sanitized = sanitizeErrorMessage(error);
    if (runId) {
      await sql`
        update public.refresh_runs set
          completed_at = now(),
          status = 'failed',
          users_processed = ${userCount},
          error_summary = ${sanitized}
        where id = ${runId}
      `.catch(() => {});
    }
    throw error;
  }
}
