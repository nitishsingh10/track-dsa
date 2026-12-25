import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { getLatestRefreshStatus, syncAllPlatformProfiles } from "@/lib/platform-batch-sync";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function POST(request: Request) {
  const session = await getSession();
  if (session?.role !== "user") {
    return NextResponse.json({ error: "Sign in to refresh the leaderboard." }, { status: 401 });
  }

  const body = (await request.json().catch(() => ({}))) as { force?: unknown };
  const force = Boolean(body.force);

  try {
    const latest = await getLatestRefreshStatus();
    if (latest.status === "running") {
      return NextResponse.json(
        { skippedOverlap: true, throttled: false, status: "running", refreshStatus: latest },
        { status: 202 },
      );
    }

    const cooldownMs = force ? 8_000 : 25_000;
    const lastAttemptMs = latest.lastAttemptedAt ? Date.parse(latest.lastAttemptedAt) : NaN;
    if (!Number.isNaN(lastAttemptMs) && Date.now() - lastAttemptMs < cooldownMs) {
      return NextResponse.json({
        skippedOverlap: false,
        throttled: true,
        status: latest.status,
        refreshStatus: latest,
      });
    }

    const result = await syncAllPlatformProfiles("manual");
    const refreshStatus = await getLatestRefreshStatus();
    return NextResponse.json({
      ...result,
      throttled: false,
      refreshStatus,
      completedAt: new Date().toISOString(),
    });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Could not refresh leaderboard." },
      { status: 502 },
    );
  }
}
